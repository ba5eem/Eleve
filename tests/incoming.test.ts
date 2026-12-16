import { test } from "node:test";
import assert from "node:assert/strict";
import { fromFile, fromLink, fromShare, linkedToIncoming } from "../src/lib/engine/incoming.ts";

test("shared postings: text, a link inside text, a link alone, and nothing", () => {
  const long = "Senior Platform Engineer. We need Kubernetes, Terraform and Go. You will own our CI pipelines and on-call rotation across three regions.";
  const a = fromShare({ title: "Platform Engineer at Brightwave", text: `${long} https://jobs.example.com/123.`, url: "" })!;
  assert.equal(a.url, "https://jobs.example.com/123");
  assert.ok(!a.posting.includes("http"), "the link is not part of the posting");
  assert.ok(a.posting.startsWith("Platform Engineer at Brightwave\n\n"));
  assert.match(a.note, /whole posting/);

  const b = fromShare({ title: "Senior Platform Engineer", text: long, url: "https://x.example/j" })!;
  assert.ok(!b.posting.startsWith("Senior Platform Engineer\n\n"), "a title already in the text isn't repeated");
  assert.equal(b.url, "https://x.example/j");

  const c = fromShare({ text: "https://jobs.example.com/9" })!;
  assert.equal(c.posting, "");
  assert.equal(c.url, "https://jobs.example.com/9");
  assert.match(c.note, /Only a link/);

  assert.equal(fromShare({}), null);
  assert.equal(fromFile("job.txt", "Line one\r\n\r\n\r\n\r\nLine two ").posting, "Line one\n\nLine two");
  assert.match(fromFile("x.pdf", "  ").note, /no text/);
});

test("a posting handed over in the address fragment (Borderless's Open in Elevé)", () => {
  const p = new URLSearchParams({ title: "Support Lead", company: "Acme", url: "https://jobs.example.com/1", jd: "Help customers.\r\n\r\n\r\n\r\nReply fast." });
  assert.deepEqual(fromLink(`#${p}`), { title: "Support Lead", company: "Acme", posting: "Help customers.\n\nReply fast.", url: "https://jobs.example.com/1" });
  assert.equal(fromLink("#url=javascript:alert(1)&title=X")!.url, "", "only http(s) links are kept");
  assert.equal(fromLink(""), null);
  assert.equal(fromLink("#company=Acme"), null, "a company alone is not a posting");
});

test("a linked posting on the paste screen: title on top, note says where it came from", () => {
  const jd = "You will help customers across time zones, answer tickets quickly and write clear help articles for the product team.";
  const a = linkedToIncoming({ title: "Support Lead", company: "Acme", posting: jd, url: "https://jobs.example.com/1" });
  assert.ok(a.posting.startsWith("Support Lead at Acme\n\n"));
  assert.equal(a.url, "https://jobs.example.com/1");
  assert.match(a.note, /Borderless/);
  const b = linkedToIncoming({ title: "Support Lead", company: "", posting: `Support Lead. ${jd}`, url: "" });
  assert.ok(b.posting.startsWith("Support Lead. "), "a title already in the text isn't repeated");
  const c = linkedToIncoming({ title: "Support Lead", company: "Acme", posting: "", url: "https://jobs.example.com/1" });
  assert.equal(c.posting, "Support Lead at Acme");
  assert.match(c.note, /copy its text/);
});
