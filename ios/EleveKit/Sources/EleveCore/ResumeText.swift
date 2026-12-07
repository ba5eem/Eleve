import Foundation
import PDFKit
import EleveEngine

/// Reads the text of a resume file on the device: PDF with PDFKit, Word with
/// the bundled reader, text as is. Nothing is uploaded.
///
/// The same limits as the web app: real resumes, even long academic CVs, sit
/// far below them, and anything larger would tie up the phone.
public enum ResumeText {
    public static let maxBytes = 15 * 1024 * 1024
    public static let maxPages = 40
    public static let maxCharacters = 200_000

    public enum Failure: Error, CustomStringConvertible, Equatable {
        case unreadable, oldWord, tooLittle, tooBig(bytes: Int), tooManyPages(Int), tooMuchText
        public var description: String {
            switch self {
            case .unreadable: "That file couldn't be read."
            case .oldWord: "Old .doc files can't be read. Save it as .docx or PDF and try again."
            case .tooLittle: "We couldn't read much text from that file. If it's a scanned image, try pasting the text instead."
            case .tooBig(let bytes): "That file is \(bytes / (1024 * 1024)) MB; resumes are usually well under \(ResumeText.maxBytes / (1024 * 1024)) MB. Check it's the right file, or save a smaller copy."
            case .tooManyPages(let pages): "That PDF has \(pages) pages; Elevé reads resumes up to \(ResumeText.maxPages) pages. Check it's the right file, or save just your resume as a PDF."
            case .tooMuchText: "That file has far more text than a resume. Check it's the right file, or paste just your resume."
            }
        }
    }

    public static func extract(from url: URL) throws -> String {
        if let size = try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize, size > maxBytes { throw Failure.tooBig(bytes: size) }
        let text: String
        switch url.pathExtension.lowercased() {
        case "pdf":
            guard let doc = PDFDocument(url: url) else { throw Failure.unreadable }
            guard doc.pageCount <= maxPages else { throw Failure.tooManyPages(doc.pageCount) }
            var pages: [String] = []
            var total = 0
            for i in 0..<doc.pageCount {
                try Task.checkCancellation()
                let page = doc.page(at: i)?.string ?? ""
                total += page.count
                guard total <= maxCharacters else { throw Failure.tooMuchText }
                pages.append(page)
            }
            text = pages.joined(separator: "\n")
        case "docx":
            text = try DocxExporter.shared.text(docx: try Data(contentsOf: url))
        case "doc":
            throw Failure.oldWord
        default:
            guard let s = try? String(contentsOf: url, encoding: .utf8) else { throw Failure.unreadable }
            text = s
        }
        guard text.count <= maxCharacters else { throw Failure.tooMuchText }
        guard text.split(whereSeparator: \.isWhitespace).count >= 30 else { throw Failure.tooLittle }
        return text
    }
}
