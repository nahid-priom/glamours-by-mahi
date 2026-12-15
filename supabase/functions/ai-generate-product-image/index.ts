/**
 * Edge Function: ai-generate-product-image
 * Gemini-backed product image generation into private ai-generated-images bucket.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-api-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

const FALLBACK_STUDIO_PROMPT =
  "Create a professional clean studio e-commerce product photo. Preserve the exact product identity, colors, and details from the source image. White or soft neutral background, soft even lighting, no props, no text, no watermarks, catalog-ready composition.";

type GenerateBody = {
  product_id?: string | null;
  variant_id?: string | null;
  draft_session_id?: string | null;
  source_storage_path?: string;
  source_bucket?: "ai-generated-images" | "product-images";
  category_id?: string | null;
  force_regenerate?: boolean;
  idempotency_key?: string;
};

type AiSettingsRow = {
  id: string;
  organization_id: string;
  enabled: boolean;
  image_model: string | null;
  brand_instructions: string | null;
  default_aspect_ratio: string | null;
  daily_org_limit: number | null;
  daily_user_limit: number | null;
};

type CategoryPromptRow = {
  prompt: string | null;
  aspect_ratio: string | null;
  is_active: boolean | null;
  is_published: boolean | null;
};

type GenerationJobRow = {
  id: string;
  organization_id: string;
  status: string;
  generated_storage_path: string | null;
  model_id: string | null;
  idempotency_key: string | null;
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function mimeFromPath(path: string): string {
  const lower = path.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  return "image/jpeg";
}

async function hasPermission(
  callerClient: ReturnType<typeof createClient>,
  key: string,
): Promise<boolean> {
  const { data, error } = await callerClient.rpc("user_has_permission", {
    p_permission_key: key,
  });
  return Boolean(data) && !error;
}

async function reserveQuota(
  admin: ReturnType<typeof createClient>,
  userId: string,
  orgId: string,
  settings: AiSettingsRow,
): Promise<{ ok: boolean; reason?: string }> {
  const { data: reserved, error } = await admin.rpc("ai_reserve_generation_quota", {
    p_user: userId,
  });

  if (!error && reserved === true) {
    return { ok: true };
  }

  if (error && !/does not exist|Could not find the function/i.test(error.message)) {
    console.warn("ai_reserve_generation_quota failed, using fallback count", error.message);
  }

  const dhakaParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = dhakaParts.find((p) => p.type === "year")?.value ?? "1970";
  const m = dhakaParts.find((p) => p.type === "month")?.value ?? "01";
  const d = dhakaParts.find((p) => p.type === "day")?.value ?? "01";
  const startIso = `${y}-${m}-${d}T00:00:00+06:00`;

  const countedStatuses = ["queued", "processing", "ready", "approved", "published"];

  const { count: orgCount } = await admin
    .from("ai_generation_jobs")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", orgId)
    .gte("created_at", startIso)
    .in("status", countedStatuses);

  const orgLimit = settings.daily_org_limit ?? 100;
  if ((orgCount ?? 0) >= orgLimit) {
    return { ok: false, reason: "Daily organization generation limit reached" };
  }

  const { count: userCount } = await admin
    .from("ai_generation_jobs")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", orgId)
    .eq("created_by", userId)
    .gte("created_at", startIso)
    .in("status", countedStatuses);

  const userLimit = settings.daily_user_limit ?? 20;
  if ((userCount ?? 0) >= userLimit) {
    return { ok: false, reason: "Daily user generation limit reached" };
  }

  return { ok: true };
}

async function signedPreviewUrl(
  admin: ReturnType<typeof createClient>,
  storagePath: string,
): Promise<string | null> {
  const { data, error } = await admin.storage
    .from("ai-generated-images")
    .createSignedUrl(storagePath, 3600);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

async function returnExistingJob(
  admin: ReturnType<typeof createClient>,
  job: GenerationJobRow,
): Promise<Response> {
  if (job.status === "ready" && job.generated_storage_path) {
    const previewSignedUrl = await signedPreviewUrl(admin, job.generated_storage_path);
    return jsonResponse({
      jobId: job.id,
      status: job.status,
      previewSignedUrl,
      model: job.model_id,
    });
  }
  return jsonResponse({
    jobId: job.id,
    status: job.status,
    previewSignedUrl: null,
    model: job.model_id,
  });
}

type GeminiImagePart = { inlineData?: { mimeType?: string; data?: string } };

async function callGeminiImage(params: {
  apiBase: string;
  apiKey: string;
  model: string;
  promptText: string;
  sourceMime: string;
  sourceBase64: string;
  aspectRatio: string;
}): Promise<{ mimeType: string; data: string }> {
  const url =
    `${params.apiBase.replace(/\/$/, "")}/v1beta/models/${params.model}:generateContent`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": params.apiKey,
    },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [
            { text: params.promptText },
            {
              inlineData: {
                mimeType: params.sourceMime,
                data: params.sourceBase64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ["IMAGE"],
        imageConfig: {
          aspectRatio: params.aspectRatio,
        },
      },
    }),
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      (payload as { error?: { message?: string } })?.error?.message ??
      `Gemini request failed (${res.status})`;
    throw new Error(msg);
  }

  const parts =
    (payload as { candidates?: Array<{ content?: { parts?: GeminiImagePart[] } }> })
      ?.candidates?.[0]?.content?.parts ?? [];

  for (const part of parts) {
    if (part.inlineData?.data) {
      return {
        mimeType: part.inlineData.mimeType ?? "image/png",
        data: part.inlineData.data,
      };
    }
  }

  throw new Error("Gemini response contained no image data");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SB_ANON_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: "Server misconfigured" }, 500);
  }

  const geminiApiKey = Deno.env.get("GEMINI_API_KEY") ?? "";
  const geminiApiBase =
    Deno.env.get("GEMINI_API_BASE_URL") ?? "https://generativelanguage.googleapis.com";
  const geminiImageModelEnv = Deno.env.get("GEMINI_IMAGE_MODEL") ?? "";

  if (!geminiApiKey) {
    return jsonResponse({ error: "Gemini not configured" }, 503);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let jobId: string | null = null;

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const jwt = authHeader.replace(/^Bearer\s+/i, "");
    if (!jwt) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const { data: callerData, error: callerErr } = await admin.auth.getUser(jwt);
    if (callerErr || !callerData.user) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const callerClient = createClient(supabaseUrl, anonKey || serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${jwt}` } },
    });

    if (!(await hasPermission(callerClient, "ai.generate"))) {
      return jsonResponse({ error: "Missing permission ai.generate" }, 403);
    }

    const { data: profile, error: profileErr } = await admin
      .from("profiles")
      .select("organization_id, branch_id")
      .eq("id", callerData.user.id)
      .maybeSingle();

    if (profileErr || !profile?.organization_id) {
      return jsonResponse({ error: "Organization not found for user" }, 403);
    }

    const orgId = profile.organization_id as string;
    const body = (await req.json()) as GenerateBody;

    const sourcePath = body.source_storage_path?.trim() ?? "";
    if (!sourcePath) {
      return jsonResponse({ error: "source_storage_path is required" }, 400);
    }
    if (/^https?:\/\//i.test(sourcePath)) {
      return jsonResponse({ error: "source_storage_path must be a storage path, not a URL" }, 400);
    }
    const orgPrefix = `${orgId}/`;
    if (!sourcePath.startsWith(orgPrefix)) {
      return jsonResponse(
        { error: `source_storage_path must start with ${orgPrefix}` },
        400,
      );
    }

    const sourceBucket = body.source_bucket ?? "product-images";
    if (sourceBucket !== "ai-generated-images" && sourceBucket !== "product-images") {
      return jsonResponse({ error: "Invalid source_bucket" }, 400);
    }

    const { data: settings, error: settingsErr } = await admin
      .from("ai_settings")
      .select(
        "id, organization_id, enabled, image_model, brand_instructions, default_aspect_ratio, daily_org_limit, daily_user_limit",
      )
      .eq("organization_id", orgId)
      .maybeSingle();

    if (settingsErr) {
      console.error("ai_settings load error", settingsErr);
      return jsonResponse({ error: "Failed to load AI settings" }, 500);
    }

    if (!settings?.enabled) {
      return jsonResponse({ error: "AI image generation is disabled for this organization" }, 403);
    }

    const idempotencyKey = body.idempotency_key?.trim() || null;
    const forceRegenerate = Boolean(body.force_regenerate);

    if (idempotencyKey && !forceRegenerate) {
      const { data: existing } = await admin
        .from("ai_generation_jobs")
        .select("id, organization_id, status, generated_storage_path, model_id, idempotency_key")
        .eq("idempotency_key", idempotencyKey)
        .maybeSingle();

      if (existing && existing.organization_id === orgId) {
        return await returnExistingJob(admin, existing as GenerationJobRow);
      }
    }

    const quota = await reserveQuota(
      admin,
      callerData.user.id,
      orgId,
      settings as AiSettingsRow,
    );
    if (!quota.ok) {
      return jsonResponse({ error: quota.reason ?? "Quota exceeded" }, 429);
    }

    let categoryPrompt: CategoryPromptRow | null = null;
    const categoryId = body.category_id?.trim() || null;
    if (categoryId) {
      const { data: catPrompt } = await admin
        .from("ai_category_prompts")
        .select("prompt, aspect_ratio, is_active, is_published")
        .eq("organization_id", orgId)
        .eq("category_id", categoryId)
        .eq("is_active", true)
        .eq("is_published", true)
        .maybeSingle();
      categoryPrompt = catPrompt as CategoryPromptRow | null;
    }

    const brandInstructions = settings.brand_instructions?.trim() ?? "";
    const categoryText = categoryPrompt?.prompt?.trim() || FALLBACK_STUDIO_PROMPT;
    const promptSnapshot = [brandInstructions, categoryText].filter(Boolean).join("\n\n");
    const aspectRatio =
      categoryPrompt?.aspect_ratio?.trim() ||
      settings.default_aspect_ratio?.trim() ||
      "3:4";
    const modelId = settings.image_model?.trim() || geminiImageModelEnv;
    if (!modelId) {
      return jsonResponse({ error: "Gemini not configured" }, 503);
    }

    const insertPayload = {
      organization_id: orgId,
      branch_id: (profile as { branch_id?: string | null }).branch_id ?? null,
      product_id: body.product_id ?? null,
      variant_id: body.variant_id ?? null,
      draft_session_id: body.draft_session_id ?? null,
      source_storage_path: sourcePath,
      status: "processing",
      idempotency_key: idempotencyKey,
      model_id: modelId,
      prompt_snapshot: promptSnapshot,
      prompt_version: 1,
      attempt_count: 1,
      created_by: callerData.user.id,
      processing_at: new Date().toISOString(),
    };

    const { data: inserted, error: insertErr } = await admin
      .from("ai_generation_jobs")
      .insert(insertPayload)
      .select("id")
      .single();

    if (insertErr) {
      if (idempotencyKey && /duplicate|unique/i.test(insertErr.message)) {
        const { data: existing } = await admin
          .from("ai_generation_jobs")
          .select("id, organization_id, status, generated_storage_path, model_id, idempotency_key")
          .eq("idempotency_key", idempotencyKey)
          .maybeSingle();
        if (existing && existing.organization_id === orgId) {
          return await returnExistingJob(admin, existing as GenerationJobRow);
        }
      }
      console.error("job insert error", insertErr);
      return jsonResponse({ error: "Failed to create generation job" }, 500);
    }

    jobId = inserted.id as string;

    const { data: sourceBlob, error: downloadErr } = await admin.storage
      .from(sourceBucket)
      .download(sourcePath);

    if (downloadErr || !sourceBlob) {
      await admin
        .from("ai_generation_jobs")
        .update({
          status: "failed",
          error_code: "SOURCE_DOWNLOAD_FAILED",
          completed_at: new Date().toISOString(),
        })
        .eq("id", jobId);
      return jsonResponse({ error: "Failed to download source image" }, 400);
    }

    const sourceBuffer = await sourceBlob.arrayBuffer();
    const sourceMime = sourceBlob.type || mimeFromPath(sourcePath);
    const sourceBase64 = arrayBufferToBase64(sourceBuffer);

    const generated = await callGeminiImage({
      apiBase: geminiApiBase,
      apiKey: geminiApiKey,
      model: modelId,
      promptText: promptSnapshot,
      sourceMime,
      sourceBase64,
      aspectRatio,
    });

    const ext = generated.mimeType.includes("png") ? "png" : generated.mimeType.includes("webp") ? "webp" : "png";
    const generatedPath = `${orgId}/jobs/${jobId}/generated.${ext}`;
    const binary = Uint8Array.from(atob(generated.data), (c) => c.charCodeAt(0));

    const { error: uploadErr } = await admin.storage
      .from("ai-generated-images")
      .upload(generatedPath, binary, {
        contentType: generated.mimeType,
        upsert: true,
      });

    if (uploadErr) {
      await admin
        .from("ai_generation_jobs")
        .update({
          status: "failed",
          error_code: "UPLOAD_FAILED",
          completed_at: new Date().toISOString(),
        })
        .eq("id", jobId);
      return jsonResponse({ error: "Failed to store generated image" }, 500);
    }

    await admin
      .from("ai_generation_jobs")
      .update({
        status: "ready",
        generated_storage_path: generatedPath,
        completed_at: new Date().toISOString(),
        usage_metadata: { aspect_ratio: aspectRatio, source_bucket: sourceBucket },
      })
      .eq("id", jobId);

    const previewSignedUrl = await signedPreviewUrl(admin, generatedPath);

    return jsonResponse({
      jobId,
      status: "ready",
      previewSignedUrl,
      model: modelId,
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Generation failed";
    console.error("ai-generate-product-image error", e);

    if (jobId) {
      await admin
        .from("ai_generation_jobs")
        .update({
          status: "failed",
          error_code: "GENERATION_FAILED",
          completed_at: new Date().toISOString(),
        })
        .eq("id", jobId);
    }

    return jsonResponse({ error: message }, 502);
  }
});