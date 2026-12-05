import Foundation
import JavaScriptCore

public enum EngineError: Error, CustomStringConvertible {
    case missingBundle
    case load(String)
    case call(function: String, message: String)
    case decode(function: String, underlying: Error)

    public var description: String {
        switch self {
        case .missingBundle: "engine.js is missing from the app bundle"
        case .load(let message): "The engine failed to load: \(message)"
        case .call(let function, let message): "\(function) failed: \(message)"
        case .decode(let function, let underlying): "Could not read the result of \(function): \(underlying)"
        }
    }
}

/// Runs the shared TypeScript engine (the same code as the web app) in
/// JavaScriptCore. Every call sends a JSON array of arguments and gets JSON
/// back, so Swift types only need to be `Codable`.
///
/// A JSContext is not thread-safe, so calls are serialized with a lock. Make
/// one engine and share it.
public final class Engine: @unchecked Sendable {
    private let context: JSContext
    private let callFunction: JSValue
    private let lock = NSLock()
    private let errors = ErrorBox()
    /// How long evaluating engine.js took, in milliseconds.
    public let evaluateMilliseconds: Double

    private final class ErrorBox: @unchecked Sendable {
        var message: String?
    }

    public init() throws {
        guard let url = Bundle.module.url(forResource: "engine", withExtension: "js") else { throw EngineError.missingBundle }
        let source = try String(contentsOf: url, encoding: .utf8)
        guard let context = JSContext() else { throw EngineError.load("could not create a JavaScript context") }
        let errors = self.errors
        context.exceptionHandler = { _, exception in
            let message = exception?.toString() ?? "unknown error"
            let stack = exception?.objectForKeyedSubscript("stack")?.toString() ?? ""
            errors.message = stack.isEmpty || stack == "undefined" ? message : "\(message)\n\(stack)"
        }
        let start = DispatchTime.now().uptimeNanoseconds
        context.evaluateScript(source, withSourceURL: url)
        evaluateMilliseconds = Double(DispatchTime.now().uptimeNanoseconds - start) / 1_000_000
        if let message = errors.message { throw EngineError.load(message) }
        guard let call = context.objectForKeyedSubscript("EleveEngine")?.objectForKeyedSubscript("call"), call.isObject else {
            throw EngineError.load("EleveEngine.call was not found")
        }
        self.context = context
        self.callFunction = call
    }

    /// Call an engine function with a JSON array of arguments; returns the result as JSON.
    public func callJSON(_ function: String, argsJSON: String) throws -> String {
        lock.lock()
        defer { lock.unlock() }
        errors.message = nil
        let result = callFunction.call(withArguments: [function, argsJSON])
        if let message = errors.message { throw EngineError.call(function: function, message: message) }
        guard let json = result?.toString() else { throw EngineError.call(function: function, message: "no result") }
        return json
    }

    /// Call an engine function with `Encodable` arguments and decode the result.
    public func call<Result: Decodable>(_ function: String, _ args: any Encodable..., as type: Result.Type = Result.self) throws -> Result {
        let encoder = JSONEncoder()
        let parts = try args.map { String(decoding: try encoder.encode($0), as: UTF8.self) }
        let json = try callJSON(function, argsJSON: "[\(parts.joined(separator: ","))]")
        do {
            return try JSONDecoder().decode(Result.self, from: Data(json.utf8))
        } catch {
            throw EngineError.decode(function: function, underlying: error)
        }
    }

    /// Every function name the engine exposes.
    public func functions() throws -> [String] {
        lock.lock()
        defer { lock.unlock() }
        let value = context.objectForKeyedSubscript("EleveEngine")?.objectForKeyedSubscript("functions")?.call(withArguments: [])
        return try JSONDecoder().decode([String].self, from: Data((value?.toString() ?? "[]").utf8))
    }
}

/// Any JSON value, for passing engine data through Swift without a full model.
public enum JSON: Codable, Sendable, Equatable {
    case null
    case bool(Bool)
    case number(Double)
    case string(String)
    case array([JSON])
    case object([String: JSON])

    public init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() { self = .null }
        else if let v = try? c.decode(Bool.self) { self = .bool(v) }
        else if let v = try? c.decode(Double.self) { self = .number(v) }
        else if let v = try? c.decode(String.self) { self = .string(v) }
        else if let v = try? c.decode([JSON].self) { self = .array(v) }
        else { self = .object(try c.decode([String: JSON].self)) }
    }

    public func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .null: try c.encodeNil()
        case .bool(let v): try c.encode(v)
        case .number(let v): try c.encode(v)
        case .string(let v): try c.encode(v)
        case .array(let v): try c.encode(v)
        case .object(let v): try c.encode(v)
        }
    }

    public subscript(key: String) -> JSON? {
        if case .object(let o) = self { return o[key] }
        return nil
    }
}
