import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-bimpulse-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

function asString(value: unknown, fallback = ""): string {
  return value == null ? fallback : String(value);
}

function dateValue(value: unknown, dateText?: unknown, timeText?: unknown): string | null {
  if (value) {
    const d = new Date(value as string | number);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  const s = asString(dateText);
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    const tm = asString(timeText).match(/^(\d{1,2}):(\d{2})$/);
    const d = new Date(Date.UTC(
      Number(m[3]), Number(m[2]) - 1, Number(m[1]),
      tm ? Number(tm[1]) : 0, tm ? Number(tm[2]) : 0
    ));
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return null;
}

function sha256Hex(value: string): Promise<string> {
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)).then((buf) =>
    Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("")
  );
}

function photosFor(issue: Record<string, any>) {
  const direct = Array.isArray(issue.photos) ? issue.photos : [];
  const fromComments = (Array.isArray(issue.comments) ? issue.comments : Array.isArray(issue.rev_comments) ? issue.rev_comments : [])
    .flatMap((c: any) => Array.isArray(c.attachments) ? c.attachments : []);
  const seen = new Set<string>();
  return [...direct, ...fromComments].flatMap((p: any) => {
    const url = typeof p === "string" ? p : asString(p?.url || p?.thumbnail_url || p?.original_url);
    if (!url || !/^https:\/\//i.test(url) || seen.has(url)) return [];
    seen.add(url);
    return [typeof p === "string" ? { url } : { ...p, url }];
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ success: false, error: "POST required" }, 405);

  try {
    const token = req.headers.get("x-bimpulse-token") || "";
    if (token.length < 24) return json({ success: false, error: "Missing or invalid Grabber token" }, 401);

    const tokenHash = await sha256Hex(token);
    const { data: tokenRow, error: tokenError } = await supabase
      .from("grabber_api_tokens")
      .select("workspace_id, created_by, source_project_id")
      .eq("token_hash", tokenHash)
      .eq("active", true)
      .maybeSingle();

    if (tokenError || !tokenRow) return json({ success: false, error: "Grabber token not recognised or disabled" }, 401);

    const body = await req.json();
    if (body?.format !== "BIMPulse-Revizto" || body?.source !== "Revizto" || !Array.isArray(body?.issues)) {
      return json({ success: false, error: "Expected a BIMPulse-Revizto payload with an issues array" }, 400);
    }
    const projectId = asString(body.projectId);
    if (!projectId || (tokenRow.source_project_id && projectId !== tokenRow.source_project_id)) {
      return json({ success: false, error: "This token is not authorised for the supplied Revizto project" }, 403);
    }
    if (body.issues.length < 1 || body.issues.length > 20) {
      return json({ success: false, error: "Send between 1 and 20 issues per request" }, 400);
    }

    const results: any[] = [];
    for (const issue of body.issues) {
      const issueId = asString(issue?.id);
      if (!issueId || !issue?.title) {
        results.push({ id: issueId || null, success: false, error: "Issue ID or title missing" });
        continue;
      }

      const externalId = "Revizto:" + issueId;
      const rawComments = Array.isArray(issue.comments) ? issue.comments : Array.isArray(issue.rev_comments) ? issue.rev_comments : [];
      const comments = rawComments.map((comment: any, index: number) => {
        const uuid = asString(comment?.uuid || comment?.id || `${issueId}-comment-${index + 1}`);
        return {
          ...comment,
          id: comment?.id || uuid,
          uuid,
          external_id: `Revizto:${issueId}:${uuid}`,
          external_created_at: dateValue(comment?.date, comment?.dateText, comment?.time),
        };
      });
      const photos = photosFor(issue);
      const creator = asString(issue.reporter || issue.creator);
      const sourcePayload = {
        ...issue,
        id: issueId,
        creator,
        external_updated_by: asString(issue.updatedBy || issue.updated_by),
        revizto_status: asString(issue.status, "unknown"),
        comments,
        rev_comments: comments,
        customFields: {
          stamp: issue.stamp ?? null,
          type: issue.type ?? null,
          priority: issue.priority ?? null,
          assignee_company: issue.assignee_company ?? null,
          reporter: issue.reporter ?? null,
          reporter_company: issue.reporter_company ?? null,
          deadline: issue.deadline ?? null,
          room: issue.room ?? null,
          zone: issue.zone ?? null,
          grid: issue.grid ?? null,
          tags: issue.tags ?? [],
          tag_events: issue.tag_events ?? [],
          createdAtText: issue.createdAtText ?? null,
          updatedAtText: issue.updatedAtText ?? null,
        },
        raw: issue,
        grabber: { format: body.format, version: body.version, extractedAt: body.extractedAt, projectId },
      };

      const payload = {
        workspace_id: tokenRow.workspace_id,
        external_id: externalId,
        title: asString(issue.title),
        description: asString(issue.description || issue.descriptionText),
        status: asString(issue.status, "unknown"),
        priority: asString(issue.priority) || null,
        source: "Revizto",
        source_payload: sourcePayload,
        photo_urls: photos,
        assignee_name: asString(issue.assignee) || null,
        discipline: asString(issue.stamp || issue.type) || null,
        level: asString(issue.level) || null,
        external_created_at: dateValue(issue.external_created_at, issue.createdAtText),
        external_updated_at: dateValue(issue.external_updated_at, issue.updatedAtText),
        updated_by: tokenRow.created_by,
      };

      const { data: existing, error: findError } = await supabase
        .from("issues")
        .select("id, internal_status, approved_at, approved_by")
        .eq("workspace_id", tokenRow.workspace_id)
        .eq("source", "Revizto")
        .eq("external_id", externalId)
        .maybeSingle();
      if (findError) {
        results.push({ id: issueId, success: false, error: findError.message });
        continue;
      }

      let saved: any;
      let action: string;
      if (existing) {
        const { data, error } = await supabase.from("issues").update(payload).eq("id", existing.id).select("id").single();
        if (error) {
          results.push({ id: issueId, success: false, error: error.message });
          continue;
        }
        saved = data;
        action = "updated";
      } else {
        const { data, error } = await supabase.from("issues")
          .insert({ ...payload, created_by: tokenRow.created_by, internal_status: "open" })
          .select("id").single();
        if (error) {
          results.push({ id: issueId, success: false, error: error.message });
          continue;
        }
        saved = data;
        action = "created";
      }

      let commentsSaved = 0;
      let commentError: string | null = null;
      for (const comment of comments) {
        const bodyText = asString(comment.text || comment.eventDetails || comment.eventType || "Revizto event");
        const externalAuthor = asString(comment.author);
        const commentPayload = {
          workspace_id: tokenRow.workspace_id,
          issue_id: saved.id,
          external_id: comment.external_id,
          title: bodyText.slice(0, 250) || "Revizto event",
          body: bodyText,
          source: "revizto",
          author_name: externalAuthor || "Revizto",
          external_author: externalAuthor || null,
          external_created_at: comment.external_created_at,
          created_by: tokenRow.created_by,
        };
        const { error: commentUpsertError } = await supabase
          .from("comments")
          .upsert(commentPayload, { onConflict: "workspace_id,external_id" });
        if (commentUpsertError) {
          commentError = commentUpsertError.message;
          break;
        }
        commentsSaved++;
      }

      if (commentError) {
        results.push({ id: issueId, success: false, action, cloudId: saved.id, commentsSaved, photos: photos.length, error: "Issue saved but comment sync failed: " + commentError });
        continue;
      }

      results.push({ id: issueId, success: true, action, cloudId: saved.id, comments: comments.length, commentsSaved, photos: photos.length });
    }

    await supabase.from("grabber_api_tokens").update({ last_used_at: new Date().toISOString() }).eq("token_hash", tokenHash);
    const failed = results.filter((r) => !r.success).length;
    return json({
      success: failed === 0,
      format: "BIMPulse-Revizto-Ingest",
      projectId,
      received: body.issues.length,
      created: results.filter((r) => r.action === "created").length,
      updated: results.filter((r) => r.action === "updated").length,
      failed,
      results,
    }, failed ? 207 : 200);
  } catch (error) {
    return json({ success: false, error: error instanceof Error ? error.message : String(error) }, 500);
  }
});