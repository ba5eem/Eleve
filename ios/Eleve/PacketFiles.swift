import SwiftUI
import UIKit
import MessageUI
import EleveCore
import EleveEngine

/// The packet's files: resume and cover letter, as PDF or Word, named like
/// the web app's downloads (`alex-rivera-platform-engineer.pdf` and
/// `alex-rivera-platform-engineer-cover-letter.pdf`).
enum PacketFiles {
    enum Kind { case pdf, docx }

    static func make(_ kind: Kind, view: PacketView, resume: RawJSON, store: AppStore) async throws -> [URL] {
        let base = view.fileBase.isEmpty ? "resume" : view.fileBase
        let folder = FileManager.default.temporaryDirectory.appending(path: "Packet-\(UUID().uuidString)", directoryHint: .isDirectory)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let resumeURL: URL
        let letterURL: URL
        switch kind {
        case .pdf:
            resumeURL = try await ResumeFiles.make(.pdf, resume: resume, baseName: base, store: store)
            let html = try await store.letterHTML(view.letter, resume: resume)
            letterURL = folder.appending(path: "\(base)-cover-letter.pdf")
            try await PDFRenderer.pdf(html: html).write(to: letterURL, options: .atomic)
        case .docx:
            resumeURL = try await ResumeFiles.make(.docx, resume: resume, baseName: base, store: store)
            let text = view.letter
            let data = try await Task.detached(priority: .userInitiated) { try DocxExporter.shared.letterDocx(text: text, resume: resume) }.value
            letterURL = folder.appending(path: "\(base)-cover-letter.docx")
            try data.write(to: letterURL, options: .atomic)
        }
        return [resumeURL, letterURL]
    }
}

/// The system share sheet for several items. `done` says whether they were
/// actually sent somewhere (not cancelled).
struct ActivitySheet: UIViewControllerRepresentable {
    let items: [Any]
    let done: (Bool) -> Void

    func makeUIViewController(context: Context) -> UIActivityViewController {
        let controller = UIActivityViewController(activityItems: items, applicationActivities: nil)
        controller.completionWithItemsHandler = { _, completed, _, _ in done(completed) }
        return controller
    }

    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}

/// Mail with the letter as the message and the files attached.
struct MailSheet: UIViewControllerRepresentable {
    let subject: String
    let body: String
    let attachments: [URL]
    let done: (Bool) -> Void

    static var canSend: Bool { MFMailComposeViewController.canSendMail() }

    func makeCoordinator() -> Coordinator { Coordinator(done: done) }

    func makeUIViewController(context: Context) -> MFMailComposeViewController {
        let mail = MFMailComposeViewController()
        mail.mailComposeDelegate = context.coordinator
        mail.setSubject(subject)
        mail.setMessageBody(body, isHTML: false)
        for url in attachments {
            if let data = try? Data(contentsOf: url) {
                mail.addAttachmentData(data, mimeType: url.pathExtension == "pdf" ? "application/pdf" : "application/octet-stream", fileName: url.lastPathComponent)
            }
        }
        return mail
    }

    func updateUIViewController(_ controller: MFMailComposeViewController, context: Context) {}

    @MainActor
    final class Coordinator: NSObject, @preconcurrency MFMailComposeViewControllerDelegate {
        let done: (Bool) -> Void
        init(done: @escaping (Bool) -> Void) { self.done = done }

        func mailComposeController(_ controller: MFMailComposeViewController, didFinishWith result: MFMailComposeResult, error: Error?) {
            controller.dismiss(animated: true)
            done(result == .sent || result == .saved)
        }
    }
}
