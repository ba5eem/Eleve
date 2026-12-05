import Foundation

/// The app's one engine. Starts in the background (creating the JavaScript
/// context is the slow part, about 300 ms on first launch) and runs every call
/// off the main thread, one at a time.
public actor EngineService {
    private var engine: Engine?
    private var loadError: Error?

    public init() {}

    /// Load the engine now so the first real call doesn't wait. Safe to call more than once.
    public func warmUp() {
        _ = try? loaded()
    }

    private func loaded() throws -> Engine {
        if let engine { return engine }
        if let loadError { throw loadError }
        do {
            let e = try Engine()
            engine = e
            return e
        } catch {
            loadError = error
            throw error
        }
    }

    /// Call an engine function; the result comes back raw.
    public func call(_ function: String, _ args: [EngineArg] = []) throws -> RawJSON {
        try loaded().callRaw(function, args)
    }

    /// Call an engine function and decode the result.
    public func call<T: Decodable & Sendable>(_ function: String, _ args: [EngineArg] = [], as type: T.Type) throws -> T {
        try call(function, args).decode(T.self)
    }
}
