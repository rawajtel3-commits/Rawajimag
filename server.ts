import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, ImageTask, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

function getStandardAi() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function getImageBetaAi() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      apiVersion: "v1beta",
      timeout: 300_000,
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function parseApiErrorMessage(err: unknown): { status: number; message: string; code?: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("403") || raw.includes("PERMISSION_DENIED") || raw.includes("API_KEY_INVALID")) {
    return {
      status: 403,
      code: "API_KEY_ERROR",
      message: "يرجى التحقق من مفتاح API في لوحة Settings > Secrets لتفعيل التوليد الذكي.",
    };
  }
  if (raw.includes("429") || raw.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      code: "PAID_KEY_REQUIRED",
      message: "يتطلب نموذج Nano Banana 3 مفتاح API مدفوعاً أو حصة استخدام متاحة عبر Settings > Secrets.",
    };
  }
  if (raw.includes("404") || raw.includes("NOT_FOUND")) {
    return {
      status: 404,
      code: "MODEL_NOT_FOUND",
      message: "تعذر الوصول إلى النموذج المطلوب حالياً. تأكد من صلاحيات مفتاح API.",
    };
  }
  return {
    status: 500,
    code: "GENERATION_FAILED",
    message: raw || "حدث خطأ غير متوقع أثناء معالجة الطلب.",
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "8mb" }));

  // Nano Banana 3 Layered SVG Generation Endpoint (v1beta, ImageTask.SVG_LAYERING)
  app.post("/api/ai/layered-svg", async (req, res) => {
    const { prompt, aspectRatio = "1:1", thinkingLevel = "MEDIUM" } = req.body ?? {};
    if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
      return res.status(400).json({ error: "يرجى إدخال وصف التصميم المطلوب." });
    }

    const imageBetaAi = getImageBetaAi();
    if (!imageBetaAi) {
      return res.status(401).json({
        code: "MISSING_API_KEY",
        error: "لم يتم ضبط مفتاح GEMINI_API_KEY على الخادم. يرجى إضافته عبر Settings > Secrets لتوليد طبقات SVG عبر Nano Banana 3.",
      });
    }

    const allowedRatios = new Set([
      "1:1",
      "2:3",
      "3:2",
      "3:4",
      "4:3",
      "4:5",
      "5:4",
      "9:16",
      "16:9",
      "21:9",
      "1:4",
      "1:8",
      "4:1",
      "8:1",
    ]);
    const safeRatio = allowedRatios.has(aspectRatio) ? aspectRatio : "1:1";
    const resolvedThinking =
      thinkingLevel === "HIGH" ? ThinkingLevel.HIGH : ThinkingLevel.MEDIUM;

    try {
      const response = await imageBetaAi.models.generateContent({
        model: "gemini-nano-banana-3",
        contents: {
          parts: [
            {
              text: prompt.trim(),
            },
          ],
        },
        config: {
          thinkingConfig: {
            thinkingLevel: resolvedThinking,
          },
          imageConfig: {
            task: ImageTask.SVG_LAYERING,
            aspectRatio: safeRatio,
          },
        },
      });

      let svgContent = "";
      let previewDataUrl = "";
      const notes: string[] = [];

      for (const part of response.candidates?.[0]?.content?.parts ?? []) {
        if (part.thought) continue;
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType ?? "";
          if (mime.includes("svg")) {
            svgContent = Buffer.from(part.inlineData.data, "base64").toString("utf-8");
          } else if (mime.startsWith("image/")) {
            previewDataUrl = `data:${mime};base64,${part.inlineData.data}`;
          }
        } else if (part.text) {
          notes.push(part.text);
        }
      }

      if (!svgContent) {
        return res.status(502).json({
          code: "EMPTY_SVG_OUTPUT",
          error: "لم يرجع النموذج ملف SVG بطبقات صالحة لهذا الوصف. جرّب وصفاً أوضح للتكوين والنصوص.",
        });
      }

      return res.json({
        svg: svgContent,
        previewDataUrl: previewDataUrl || null,
        notes: notes.join("\n").trim() || null,
      });
    } catch (err) {
      const parsed = parseApiErrorMessage(err);
      return res.status(parsed.status).json({
        code: parsed.code,
        error: parsed.message,
      });
    }
  });

  // Smart Campaign Copy Generator using gemini-4-hydrogen
  app.post("/api/ai/campaign-copy", async (req, res) => {
    const { topic, audience, tone } = req.body ?? {};
    if (!topic || typeof topic !== "string" || !topic.trim()) {
      return res.status(400).json({ error: "يرجى إدخال موضوع الحملة الإعلانية." });
    }

    const ai = getStandardAi();
    if (!ai) {
      return res.status(401).json({
        code: "MISSING_API_KEY",
        error: "مفتاح GEMINI_API_KEY غير مضبوط على الخادم.",
      });
    }

    try {
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `أنت كاتب محتوى إعلاني محترف لتطبيق "رواج التقني". اكتب نصوصاً تسويقية عربية قصيرة وقوية للافتة إعلانية حول: "${topic.trim()}". الجمهور المستهدف: "${audience || "رواد الأعمال والشركات التقنية"}". النبرة: "${tone || "احترافية وعصرية"}".`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              kicker: { type: Type.STRING, description: "وسم أو عبارة تمهيدية قصيرة من كلمتين إلى ثلاث كلمات" },
              headline: { type: Type.STRING, description: "عنوان رئيسي جذاب من 3 إلى 6 كلمات" },
              subheadline: { type: Type.STRING, description: "وصف داعم واضح من 7 إلى 12 كلمة" },
              cta: { type: Type.STRING, description: "نص زر إجراء قصير من كلمتين إلى ثلاث كلمات" },
            },
            required: ["kicker", "headline", "subheadline", "cta"],
          },
        },
      });

      const rawJson = (response.text ?? "{}").trim();
      const parsed = JSON.parse(rawJson);
      return res.json(parsed);
    } catch (err) {
      const parsed = parseApiErrorMessage(err);
      return res.status(parsed.status).json({
        code: parsed.code,
        error: parsed.message,
      });
    }
  });

  if (process.env.NODE_ENV === "production") {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
