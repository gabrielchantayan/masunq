<script lang="ts">
  import { marked } from "marked";
  import DOMPurify from "dompurify";
  let {
    title,
    body,
    small = false,
  }: { title: string; body: string; small?: boolean } = $props();
  // Set the fragment base before base-uri 'none' blocks further base elements.
  const policy = `<meta charset="UTF-8"><base href="about:srcdoc"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; base-uri 'none'; form-action 'none';">`;
  function content(raw: string) {
    if (/^\s*</.test(raw)) return raw;
    return (
      `<style>body{background:#faf9f5;color:#292822;font:18px/1.6 Georgia;padding:5%;max-width:680px;margin:auto}pre{white-space:pre-wrap}h1{font-weight:400;font-size:2.4em;line-height:1.1}</style>` +
      DOMPurify.sanitize(marked.parse(raw, { async: false }), {
        USE_PROFILES: { html: true },
      })
    );
  }
</script>

<iframe
  {title}
  referrerpolicy="no-referrer"
  sandbox={small ? "" : "allow-scripts"}
  srcdoc={policy + content(body)}
></iframe>
