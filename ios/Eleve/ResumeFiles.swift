import SwiftUI
import UIKit
import WebKit
import EleveCore
import EleveEngine
import EleveUI

/// Makes the files the Review step exports, named like the web app's
/// downloads (`alex-rivera-northwind.pdf`), in a temporary folder.
enum ResumeFiles {
    static func make(_ format: ExportFormat, resume: RawJSON, baseName: String, store: AppStore) async throws -> URL {
        let data: Data
        switch format {
        case .pdf:
            data = try await PDFRenderer.pdf(html: try await store.resumeHTML(resume))
        case .docx:
            data = try await Task.detached(priority: .userInitiated) { try DocxExporter.shared.docx(resume: resume) }.value
        case .txt:
            data = Data(try await store.resumeText(resume).utf8)
        }
        let folder = FileManager.default.temporaryDirectory.appending(path: "Exports", directoryHint: .isDirectory)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let url = folder.appending(path: "\(baseName.isEmpty ? "resume" : baseName).\(format.fileExtension)")
        try data.write(to: url, options: .atomic)
        return url
    }
}

/// The new design's Share: the resume or cover letter as PDF, Word or text,
/// named like the web's downloads. The words come from the shared engine
/// (`exportDoc`); this only makes the file.
enum NextFiles {
    @MainActor
    static func make(_ format: DocFormat, resume: RawJSON, letter: String?, fileBase: String, store: AppStore) async throws -> URL {
        guard let letter else {
            return try await ResumeFiles.make(ExportFormat(rawValue: format.rawValue) ?? .pdf, resume: resume, baseName: fileBase, store: store)
        }
        let data: Data
        switch format {
        case .pdf:
            data = try await PDFRenderer.pdf(html: try await store.letterHTML(letter, resume: resume))
        case .docx:
            data = try await Task.detached(priority: .userInitiated) { try DocxExporter.shared.letterDocx(text: letter, resume: resume) }.value
        case .txt:
            data = Data(letter.utf8)
        }
        let folder = FileManager.default.temporaryDirectory.appending(path: "Exports", directoryHint: .isDirectory)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let url = folder.appending(path: "\(fileBase.isEmpty ? "cover-letter" : fileBase).\(format.rawValue)")
        try data.write(to: url, options: .atomic)
        return url
    }
}

/// Prints the resume HTML to a paginated US Letter PDF with the margins the
/// web app's print stylesheet uses (0.6 inch).
@MainActor
final class PDFRenderer: NSObject, WKNavigationDelegate {
    private var continuation: CheckedContinuation<Void, Error>?

    static func pdf(html: String) async throws -> Data {
        let page = CGRect(x: 0, y: 0, width: 612, height: 792)
        let web = WKWebView(frame: page)
        let renderer = PDFRenderer()
        web.navigationDelegate = renderer
        try await withCheckedThrowingContinuation { continuation in
            renderer.continuation = continuation
            web.loadHTMLString(html, baseURL: nil)
        }
        let printer = UIPrintPageRenderer()
        printer.addPrintFormatter(web.viewPrintFormatter(), startingAtPageAt: 0)
        printer.setValue(page, forKey: "paperRect")
        printer.setValue(page.insetBy(dx: 43.2, dy: 43.2), forKey: "printableRect")
        let data = NSMutableData()
        UIGraphicsBeginPDFContextToData(data, page, [kCGPDFContextTitle as String: "Resume"])
        printer.prepare(forDrawingPages: NSRange(location: 0, length: printer.numberOfPages))
        for index in 0..<printer.numberOfPages {
            UIGraphicsBeginPDFPage()
            printer.drawPage(at: index, in: UIGraphicsGetPDFContextBounds())
        }
        UIGraphicsEndPDFContext()
        return data as Data
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        continuation?.resume()
        continuation = nil
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        continuation?.resume(throwing: error)
        continuation = nil
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        continuation?.resume(throwing: error)
        continuation = nil
    }
}

/// The system share sheet for a file.
struct ShareSheet: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [url], applicationActivities: nil)
    }
    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}

extension URL: @retroactive Identifiable {
    public var id: String { absoluteString }
}
