import Foundation
import PDFKit
import EleveEngine

/// Reads the text of a resume file on the device: PDF with PDFKit, Word with
/// the bundled reader, text as is. Nothing is uploaded.
public enum ResumeText {
    public enum Failure: Error, CustomStringConvertible {
        case unreadable, oldWord, tooLittle
        public var description: String {
            switch self {
            case .unreadable: "That file couldn't be read."
            case .oldWord: "Old .doc files can't be read. Save it as .docx or PDF and try again."
            case .tooLittle: "We couldn't read much text from that file. If it's a scanned image, try pasting the text instead."
            }
        }
    }

    public static func extract(from url: URL) throws -> String {
        let text: String
        switch url.pathExtension.lowercased() {
        case "pdf":
            guard let doc = PDFDocument(url: url) else { throw Failure.unreadable }
            text = (0..<doc.pageCount).compactMap { doc.page(at: $0)?.string }.joined(separator: "\n")
        case "docx":
            text = try DocxExporter.shared.text(docx: try Data(contentsOf: url))
        case "doc":
            throw Failure.oldWord
        default:
            guard let s = try? String(contentsOf: url, encoding: .utf8) else { throw Failure.unreadable }
            text = s
        }
        guard text.split(whereSeparator: \.isWhitespace).count >= 30 else { throw Failure.tooLittle }
        return text
    }
}
