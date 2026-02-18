import crypto from "crypto";

const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN;
const WHATSAPP_PHONE_NUMBER_ID = process.env.WHATSAPP_PHONE_NUMBER_ID;
const WHATSAPP_APP_SECRET = process.env.WHATSAPP_APP_SECRET;

export function verifyWebhookSignature(
  rawBody: Buffer,
  signature: string | undefined
): boolean {
  if (!WHATSAPP_APP_SECRET || !signature) return false;
  try {
    const expectedSig =
      "sha256=" +
      crypto
        .createHmac("sha256", WHATSAPP_APP_SECRET)
        .update(rawBody)
        .digest("hex");
    const expBuf = Buffer.from(expectedSig);
    const sigBuf = Buffer.from(signature);
    if (expBuf.length !== sigBuf.length) return false;
    return crypto.timingSafeEqual(expBuf, sigBuf);
  } catch {
    return false;
  }
}

export async function sendWhatsappMessage(
  to: string,
  message: string
): Promise<void> {
  if (!WHATSAPP_TOKEN || !WHATSAPP_PHONE_NUMBER_ID) {
    console.log(`[WhatsApp] Would send to ${to}: ${message}`);
    return;
  }

  try {
    const url = `https://graph.facebook.com/v21.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`;
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${WHATSAPP_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to,
        type: "text",
        text: { body: message },
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error(`[WhatsApp] Error sending message: ${err}`);
    }
  } catch (error) {
    console.error("[WhatsApp] Send error:", error);
  }
}

export async function downloadWhatsappMedia(mediaId: string): Promise<Buffer> {
  if (!WHATSAPP_TOKEN) {
    throw new Error("WHATSAPP_TOKEN not configured");
  }

  const metaUrl = `https://graph.facebook.com/v21.0/${mediaId}`;
  const metaRes = await fetch(metaUrl, {
    headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}` },
  });
  if (!metaRes.ok) {
    throw new Error(`Failed to get media URL: ${await metaRes.text()}`);
  }
  const metaData = (await metaRes.json()) as { url: string };

  const mediaRes = await fetch(metaData.url, {
    headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}` },
  });
  if (!mediaRes.ok) {
    throw new Error(`Failed to download media: ${mediaRes.status}`);
  }

  const arrayBuffer = await mediaRes.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

export function extractWebhookMessage(body: any): {
  from: string;
  text: string;
  messageId: string;
  type: string;
  mediaId?: string;
} | null {
  try {
    const entry = body?.entry?.[0];
    const changes = entry?.changes?.[0];
    const value = changes?.value;
    const messages = value?.messages;

    if (!messages || messages.length === 0) return null;

    const msg = messages[0];
    const from = msg.from;
    const messageId = msg.id;
    const type = msg.type;

    let text = "";
    let mediaId: string | undefined;

    if (type === "text") {
      text = msg.text?.body || "";
    } else if (type === "interactive") {
      text = msg.interactive?.button_reply?.title || msg.interactive?.list_reply?.title || "";
    } else if (type === "audio") {
      mediaId = msg.audio?.id;
    }

    return { from, text, messageId, type, mediaId };
  } catch {
    return null;
  }
}
