import Foundation
import EleveEngine

/// The file types a resume or cover letter downloads as.
public enum ExportFormat: String, CaseIterable, Sendable, Hashable, Identifiable {
    case pdf, docx, txt
    public var id: String { rawValue }
    public var label: String {
        switch self {
        case .pdf: "PDF"
        case .docx: "Word"
        case .txt: "Text"
        }
    }
    public var fileExtension: String { rawValue }
}

extension AppStore {
    /// The resume as print-ready HTML (for the PDF).
    public func resumeHTML(_ resume: RawJSON) async throws -> String {
        try await engine.call("toHtml", [.raw(resume)], as: String.self)
    }

    public func resumeText(_ resume: RawJSON) async throws -> String {
        try await engine.call("toPlainText", [.raw(resume)], as: String.self)
    }

    /// The cover letter as a printable page.
    public func letterHTML(_ text: String, resume: RawJSON) async throws -> String {
        try await engine.call("letterHTML", [.value(text), .raw(resume)], as: String.self)
    }

    /// Fill the library with the fictional sample profile. Only tests and the
    /// DEBUG demo flags use it: the app itself always starts empty.
    public func useSampleLibrary() async throws {
        try await putLibrary(try await engine.call("sampleLibrary"))
    }
}

/// Where a shared resume or letter is written: only for as long as the share sheet needs it.
public enum SharedFiles {
    public static var folder: URL { FileManager.default.temporaryDirectory.appending(path: "Exports", directoryHint: .isDirectory) }

    /// Write a file to share, named like the web's downloads.
    public static func write(_ data: Data, name: String) throws -> URL {
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let url = folder.appending(path: name)
        try data.write(to: url, options: .atomic)
        return url
    }

    /// Remove every file made for sharing.
    public static func clear() {
        try? FileManager.default.removeItem(at: folder)
    }
}
