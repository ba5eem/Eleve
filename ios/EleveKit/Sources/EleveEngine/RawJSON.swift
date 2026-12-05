import Foundation

/// Engine data kept exactly as the engine wrote it. Swift passes it back to the
/// engine untouched, so fields Swift has no model for are never lost, and
/// decodes only the parts a screen shows.
public struct RawJSON: Sendable, Hashable, CustomStringConvertible {
    public let text: String

    public init(_ text: String) { self.text = text }

    public static let null = RawJSON("null")

    public var isNull: Bool { text == "null" }

    /// Decode the parts a screen needs; unknown fields are ignored.
    public func decode<T: Decodable>(_ type: T.Type = T.self) throws -> T {
        try JSONDecoder().decode(T.self, from: Data(text.utf8))
    }

    public var description: String { text }
}

/// One argument to an engine call: engine data passed through as-is, or a Swift
/// value encoded to JSON.
public enum EngineArg: Sendable {
    case raw(RawJSON)
    case value(any Encodable & Sendable)

    func json(_ encoder: JSONEncoder) throws -> String {
        switch self {
        case .raw(let raw): raw.text
        case .value(let value): String(decoding: try encoder.encode(value), as: UTF8.self)
        }
    }
}

extension Engine {
    /// Call an engine function with a mix of raw engine data and Swift values;
    /// the result comes back raw.
    public func callRaw(_ function: String, _ args: [EngineArg]) throws -> RawJSON {
        let encoder = JSONEncoder()
        let parts = try args.map { try $0.json(encoder) }
        return RawJSON(try callJSON(function, argsJSON: "[\(parts.joined(separator: ","))]"))
    }
}

/// Lets call sites write `[.raw(app), "summary"]`.
extension EngineArg: ExpressibleByStringLiteral, ExpressibleByIntegerLiteral, ExpressibleByBooleanLiteral {
    public init(stringLiteral value: String) { self = .value(value) }
    public init(integerLiteral value: Int) { self = .value(value) }
    public init(booleanLiteral value: Bool) { self = .value(value) }
}
