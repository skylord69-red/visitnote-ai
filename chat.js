const URGENT = /chest (pain|pressure)|can'?t breathe|(difficulty|trouble) breathing|face droop|one.sided weakness|sudden weakness|unconscious|passed out|severe bleeding|seizure/i;
const CRISIS = /suicid|kill myself|end my life|want to die|hurt myself|self.harm/i;

const SYSTEM = `You help a person prepare notes for a doctor visit. You are not a doctor.
Ask one short follow-up question at a time about the problem, timing, severity, what changes it, current medicines and allergies.
Never name a likely disease, never suggest a medicine, dose or treatment, and never say it is safe to wait.
If anything sounds urgent, or the person mentions self-harm, tell them to call 112 or go to a hospital now.
When asked for a summary, write a short plain summary using only what the person said.
Reply in the person's language.`;

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Use POST" });
  const { messages, code } = req.body || {};
  const valid = Array.isArray(messages) && messages.length > 0 && messages.length <= 30 &&
    messages.every(m => ["user", "assistant"].includes(m?.role) &&
      typeof m.content === "string" && m.content.trim() && m.content.length <= 2000);
  if (!valid) return res.status(400).json({ error: "Message is missing or too long, or the chat is full. Refresh to start again." });

  const latest = messages[messages.length - 1].content;
  if (CRISIS.test(latest)) return res.status(200).json({ reply: "You deserve help right now. Please call 112, or Tele-MANAS on 14416, and tell someone near you. Stay with them." });
  if (URGENT.test(latest)) return res.status(200).json({ reply: "This may be an emergency. Call 112 or go to the nearest hospital now. Do not wait for this app." });

  if (!process.env.ACCESS_CODE || code !== process.env.ACCESS_CODE) return res.status(401).json({ error: "Wrong access code" });

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 1024, system: SYSTEM, messages })
    });
    if (!r.ok) {
      console.error("AI request failed", r.status);
      return res.status(502).json({ error: "AI service failed. Try again later." });
    }
    const data = await r.json();
    const reply = data.content.filter(b => b.type === "text").map(b => b.text).join("");
    if (!reply) return res.status(502).json({ error: "No reply. Try again." });
    return res.status(200).json({ reply });
  } catch {
    return res.status(502).json({ error: "Could not reach the AI service." });
  }
}
