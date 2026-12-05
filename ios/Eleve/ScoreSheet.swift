import SwiftUI
import EleveCore
import EleveUI

/// "How is this calculated?": the two scores and the web app's explanation.
struct ScoreSheet: View {
    let score: Scores
    let baseline: FlowView.Detail.Baseline?
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HStack(spacing: 12) {
                        tile("Job alignment", Int(score.alignment.rounded()), from: baseline.map { Int($0.alignment.rounded()) })
                        tile("Resume readiness", Int(score.readiness.rounded()), from: nil)
                    }
                    VStack(alignment: .leading, spacing: 10) {
                        row("Requirement coverage", score.coverage, weight: "65%")
                        row("Evidence-backed keywords", score.keywords, weight: "35%")
                        Divider()
                        row("Formatting", score.format, weight: "50%")
                        row("Content quality", score.quality, weight: "50%")
                    }
                    .card()
                    VStack(alignment: .leading, spacing: 12) {
                        Text("Both numbers are estimates computed by fixed, published rules on your iPhone. They are not a prediction of how an employer or an applicant tracking system will rank you.")
                        Text("**Job alignment** combines *requirement coverage* (65%): how many of the job's requirements your resume backs with real content, with required items counting three times as much as nice-to-haves; and *evidence-backed keywords* (35%): posting keywords that appear in your summary or experience count fully, keywords only in your skills list count half.")
                        Text("**Resume readiness** combines *formatting* (contact details, standard sections, consistent dates, plain characters) and *content quality* (summary length, measurable results, action verbs, no filler phrases), 50% each.")
                        Text("Repeating a keyword never adds points. You can continue at any score.")
                    }
                    .font(.system(size: 15))
                    .foregroundStyle(Theme.text)
                }
                .padding(Theme.pagePadding)
            }
            .background(Theme.bg)
            .navigationTitle("How the score works")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
    }

    private func tile(_ label: String, _ value: Int, from: Int?) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            SectionLabel(label)
            HStack(alignment: .firstTextBaseline, spacing: 6) {
                if let from, from != value {
                    Text("\(from) →").font(.system(size: 17)).foregroundStyle(Theme.muted)
                }
                Text("\(value)").font(.system(size: 34, weight: .bold)).foregroundStyle(Theme.tone(for: value).fg)
            }
        }
        .card()
        .accessibilityElement(children: .combine)
    }

    private func row(_ label: String, _ value: Double, weight: String) -> some View {
        HStack {
            Text(label).font(.system(size: 15))
            Text(weight).font(.system(size: 13)).foregroundStyle(Theme.muted)
            Spacer()
            Text("\(Int(value.rounded()))").font(.system(size: 15, weight: .semibold)).monospacedDigit()
        }
    }
}
