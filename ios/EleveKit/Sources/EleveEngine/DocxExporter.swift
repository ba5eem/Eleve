import Foundation
import JavaScriptCore

/// Makes Word (.docx) files with the web app's exporter (`docx.js`), in a
/// JavaScript context of its own that is only created the first time.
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
        let toDocx = try loaded()
        final class Box { var base64: String?; var error: String? }
        let box = Box()
        let resolve: @convention(block) (JSValue) -> Void = { box.base64 = $0.toString() }
        let reject: @convention(block) (JSValue) -> Void = { box.error = $0.toString() }
        guard let promise = toDocx.call(withArguments: [resume.text]), promise.isObject else {
            throw EngineError.call(function: "toDocx", message: "no Promise returned")
        }
        promise.invokeMethod("then", withArguments: [unsafeBitCast(resolve, to: AnyObject.self), unsafeBitCast(reject, to: AnyObject.self)])
        if let error = box.error { throw EngineError.call(function: "toDocx", message: error) }
        guard let base64 = box.base64, let data = Data(base64Encoded: base64) else {
            throw EngineError.call(function: "toDocx", message: "the export did not finish")
        }
        return data
    }

    private func loaded() throws -> JSValue {
        if let function { return function }
        guard let url = Bundle.module.url(forResource: "docx", withExtension: "js") else { throw EngineError.missingBundle }
        let source = try String(contentsOf: url, encoding: .utf8)
        guard let context = JSContext() else { throw EngineError.load("could not create a JavaScript context") }
        var failure: String?
        context.exceptionHandler = { _, exception in failure = exception?.toString() ?? "unknown error" }
        context.evaluateScript(source, withSourceURL: url)
        if let failure { throw EngineError.load(failure) }
        guard let fn = context.objectForKeyedSubscript("EleveDocx")?.objectForKeyedSubscript("toDocx"), fn.isObject else {
            throw EngineError.load("EleveDocx.toDocx was not found")
        }
        function = fn
        return fn
    }
}
