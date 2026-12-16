import Foundation
import JavaScriptCore

/// Makes and reads Word (.docx) files with `docx.js` (the web app's exporter
/// plus a reader for importing), in a JavaScript context of its own that is
/// only created the first time.
///
/// The exporter returns a Promise but never waits on a timer, so the Promise
/// settles while JavaScriptCore drains its job queue at the end of the call.
public final class DocxExporter: @unchecked Sendable {
    public static let shared = DocxExporter()

    private let lock = NSLock()
    private var function: JSValue?

    public init() {}

    /// The .docx bytes for a resume (engine `Resume` JSON).
    public func docx(resume: RawJSON) throws -> Data {
        lock.lock()
        defer { lock.unlock() }
        return try settle("toDocx", try loaded(), [resume.text])
    }

    /// The .docx bytes for a cover letter (its plain text), with the name and contact line from the resume it goes with.
    public func letterDocx(text: String, resume: RawJSON) throws -> Data {
        lock.lock()
        defer { lock.unlock() }
        _ = try loaded()
        guard let fn = namespace?.objectForKeyedSubscript("toLetterDocx"), fn.isObject else { throw EngineError.load("EleveDocx.toLetterDocx was not found") }
        return try settle("toLetterDocx", fn, [text, resume.text])
    }

    /// Call an exporter that returns a Promise of base64 and wait for it to settle.
    private func settle(_ name: String, _ fn: JSValue, _ args: [Any]) throws -> Data {
        final class Box { var base64: String?; var error: String? }
        let box = Box()
        let resolve: @convention(block) (JSValue) -> Void = { box.base64 = $0.toString() }
        let reject: @convention(block) (JSValue) -> Void = { box.error = $0.toString() }
        guard let promise = fn.call(withArguments: args), promise.isObject else {
            throw EngineError.call(function: name, message: "no Promise returned")
        }
        promise.invokeMethod("then", withArguments: [unsafeBitCast(resolve, to: AnyObject.self), unsafeBitCast(reject, to: AnyObject.self)])
        if let error = box.error { throw EngineError.call(function: name, message: error) }
        guard let base64 = box.base64, let data = Data(base64Encoded: base64) else {
            throw EngineError.call(function: name, message: "the export did not finish")
        }
        return data
    }

    /// The text of a Word file, one paragraph per line, list items marked with "• ".
    public func text(docx data: Data) throws -> String {
        lock.lock()
        defer { lock.unlock() }
        _ = try loaded()
        guard let read = namespace?.objectForKeyedSubscript("readDocx"), read.isObject else { throw EngineError.load("EleveDocx.readDocx was not found") }
        failure.message = nil
        let result = read.call(withArguments: [data.base64EncodedString()])
        if let message = failure.message { throw EngineError.call(function: "readDocx", message: message) }
        guard let text = result?.toString() else { throw EngineError.call(function: "readDocx", message: "no result") }
        return text
    }

    private final class Failure: @unchecked Sendable { var message: String? }
    private let failure = Failure()
    private var namespace: JSValue?

    private func loaded() throws -> JSValue {
        if let function { return function }
        guard let url = Bundle.module.url(forResource: "docx", withExtension: "js") else { throw EngineError.missingBundle }
        let source = try String(contentsOf: url, encoding: .utf8)
        guard let context = JSContext() else { throw EngineError.load("could not create a JavaScript context") }
        let failure = self.failure
        failure.message = nil
        context.exceptionHandler = { _, exception in failure.message = exception?.toString() ?? "unknown error" }
        context.evaluateScript(source, withSourceURL: url)
        if let message = failure.message { throw EngineError.load(message) }
        let namespace = context.objectForKeyedSubscript("EleveDocx")
        guard let fn = namespace?.objectForKeyedSubscript("toDocx"), fn.isObject else {
            throw EngineError.load("EleveDocx.toDocx was not found")
        }
        self.namespace = namespace
        function = fn
        return fn
    }
}
