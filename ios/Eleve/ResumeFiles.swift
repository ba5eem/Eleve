import SwiftUI
import UIKit
import WebKit
import EleveCore
import EleveEngine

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

/// The resume as it will print, in a scrollable page.
struct ResumePreview: UIViewRepresentable {
    let html: String

    func makeUIView(context: Context) -> WKWebView {
        let web = WKWebView()
        web.isOpaque = false
        web.backgroundColor = .white
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {
        let page = html.replacingOccurrences(of: "<head>", with: "<head><style>body{padding:20px}</style>")
        web.loadHTMLString(page, baseURL: nil)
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
