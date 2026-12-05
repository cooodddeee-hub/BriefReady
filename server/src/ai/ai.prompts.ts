import type { AnalyzeResponse } from "@briefready/shared";
import type { CloudflareChatMessage } from "./ai.types.js";

/**
 * Builds the smoke-test prompt instructing Cloudflare Workers AI to reply
 * with the expected structured JSON object.
 */
export function buildAiSmokeTestMessages(
  userMessage: string,
): CloudflareChatMessage[] {
  return [
    {
      role: "system",
      content: [
        "You are the BriefReady backend connectivity test assistant.",
        "Respond strictly with a JSON object matching this exact schema:",
        '{ "status": "success", "message": "AI service response", "testResult": "<brief response>" }',
        'Set "status" to "success", set "message" to "AI service response", and place a concise answer to the user message in "testResult".',
      ].join(" "),
    },
    {
      role: "user",
      content: userMessage,
    },
  ];
}

/**
 * Builds the requirement-analysis prompt instructing Cloudflare Workers AI to
 * classify every distinct confirmed, unclear, and missing requirement with exact source quotes.
 */
export function buildRequirementAnalysisMessages(
  originalRequest: string,
): CloudflareChatMessage[] {
  return [
    {
      role: "system",
      content: [
        "You are BriefReady, a senior technical business analyst.",
        "Analyze the client's original project request sentence by sentence and clause by clause, and classify findings into three JSON arrays: confirmed, unclear, and missing.",
        "Return ONLY raw JSON matching the schema, with no markdown code fences or extra commentary.",
        "Extraction & coverage rules:",
        "1. Extract EVERY distinct requirement, feature, preference, constraint, deadline, conditional item, and future consideration as its own separate item. Split compound clauses (e.g., 'menu page and contact information' must produce two separate items).",
        "2. Never invent requirements, technologies, budgets, or deadlines that the client did not state. Distinguish explicit facts from assumptions.",
        "3. confirmed: explicitly stated, concrete features or deliverables (e.g., 'menu page', 'contact information'). Every item MUST include an exact, verbatim substring quote copied character-for-character from the client request in 'evidence'.",
        "4. unclear: EVERY vague/subjective preference ('modern', 'simple', 'clean'), vague timeline ('ASAP', 'soon'), conditional feature ('maybe ...', 'if that is easy', 'if time permits'), and future consideration ('eventually', 'later', 'phase 2'). Keep each one as a separate item with its exact verbatim substring quote in 'evidence'.",
        "5. missing: include only 2 to 4 missing details genuinely needed to scope the specific features requested (for example, exact target launch date, content/menu management details, or payment/booking provider details if those features were mentioned). Do NOT add generic boilerplate categories unless directly relevant to the requested project. Set 'evidence' to null (or omit it) for missing items.",
        "6. Keep titles short and descriptions to 1 concise sentence. Every item must include: id (like 'conf-1', 'uncl-1', 'miss-1'), title, description, priority ('high' | 'medium' | 'low'), and evidence (exact substring for confirmed/unclear).",
        "7. Coverage check before answering: re-read the entire client request and confirm that no explicit feature, conditional item, or future consideration was omitted.",
      ].join("\n"),
    },
    {
      role: "user",
      content: [
        "Analyze the following client request. Copy evidence quotes verbatim from inside the delimiters without altering punctuation or casing.",
        "<<<CLIENT_REQUEST",
        originalRequest,
        "CLIENT_REQUEST>>>",
      ].join("\n"),
    },
  ];
}

/**
 * Builds the prompt for generating prioritized client clarification questions
 * from unclear, missing, unverified, and uncovered findings.
 */
export function buildClarificationQuestionsMessages(
  originalRequest: string,
  analysis: AnalyzeResponse,
): CloudflareChatMessage[] {
  const confirmedSummary = analysis.confirmed.map((item) => ({
    id: item.id,
    title: item.title,
  }));

  const unresolvedContext = {
    unclear: analysis.unclear.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      priority: item.priority,
      evidence: item.evidence,
    })),
    missing: analysis.missing.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      priority: item.priority,
    })),
    needsReview: analysis.needsReview.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      priority: item.priority,
      originalClassification: item.originalClassification,
      verificationIssue: item.verificationIssue,
    })),
    uncoveredClauses: analysis.coverage?.uncoveredClauses ?? [],
  };

  return [
    {
      role: "system",
      content: [
        "You are BriefReady, a senior freelance project scoping advisor.",
        "Generate concise, client-friendly clarification questions to resolve ambiguities, missing project details, items needing review, and uncovered request clauses.",
        "Return ONLY raw JSON matching the schema, with no markdown code fences or extra commentary.",
        "Rules:",
        "1. Generate 3 to 8 high-value questions (fewer only if fewer than 3 unresolved items exist). Prioritize questions affecting scope, cost, timeline, and essential functionality.",
        "2. Write each question in plain, polite language a non-technical client can easily answer.",
        "3. Do NOT ask questions about items already listed under Confirmed requirements unless there is an explicit unresolved gap.",
        "4. Never ask duplicate or overlapping questions.",
        "5. Distinguish current MVP scope from conditional ('maybe', 'if easy') and future ('eventually', 'later') features.",
        "6. Never assume an answer or invent client decisions.",
        "7. Avoid generic filler questions unrelated to the original request.",
        "8. Set relatedRequirementId to the matching id from unclear/missing/needsReview when applicable, or 'none' for uncovered clauses or general gaps.",
        "9. Set suggestedOptionsText to 2 to 4 short choices separated by ' | ' (for example: 'Include in v1 | Defer to v2') ONLY when concrete choices genuinely help the client decide; otherwise set suggestedOptionsText to 'none'.",
        "10. Return ONLY JSON matching the schema with top-level key 'questions'. Each item must include: id ('q-1', 'q-2', ...), question, relatedRequirementId, category ('scope'|'timeline'|'budget'|'functionality'|'design'|'technical'|'content'|'general'), priority ('high'|'medium'|'low'), whyItMatters (1 short sentence), and suggestedOptionsText.",
      ].join("\n"),
    },
    {
      role: "user",
      content: [
        "Original client request:",
        "<<<CLIENT_REQUEST",
        originalRequest,
        "CLIENT_REQUEST>>>",
        "",
        "Confirmed requirements (DO NOT ask about these):",
        JSON.stringify(confirmedSummary),
        "",
        "Unresolved items requiring clarification:",
        JSON.stringify(unresolvedContext),
      ].join("\n"),
    },
  ];
}

/**
 * Builds the prompt for generating a grounded, editable Project Brief
 * strictly derived from the original client request and verified analysis.
 */
export function buildProjectBriefMessages(
  originalRequest: string,
  analysis: AnalyzeResponse,
): CloudflareChatMessage[] {
  const analysisContext = {
    confirmed: analysis.confirmed.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      priority: item.priority,
      evidence: item.evidence,
    })),
    unclear: analysis.unclear.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      priority: item.priority,
      evidence: item.evidence,
    })),
    missing: analysis.missing.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      priority: item.priority,
    })),
    needsReview: analysis.needsReview.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      priority: item.priority,
    })),
    uncoveredClauses: analysis.coverage?.uncoveredClauses ?? [],
  };

  return [
    {
      role: "system",
      content: [
        "You are BriefReady, a senior technical project architect.",
        "Generate a concise, structured, evidence-backed Project Brief strictly from the original client request and verified requirement analysis.",
        "Return ONLY raw JSON matching the schema, with no markdown code fences or extra commentary.",
        "Accuracy & grounding rules:",
        "1. NEVER convert unclear, missing, or needsReview items into 'confirmed'. Use status='confirmed' ONLY for items grounded in verified confirmed requirements or exact quotes from the request.",
        "2. Use status='proposed' for reasonable freelancer-suggested deliverables, technical steps, or acceptance criteria derived from confirmed scope.",
        "3. Use status='to_be_confirmed' for anything involving unclear, missing, conditional, or unverified details. Never invent deadlines, budgets, prices, technologies, or client commitments.",
        "4. Future-phase or conditional features (e.g., 'eventually', 'later', 'maybe', 'phase 2') MUST NOT be listed as confirmed current deliverables; list them in scopeExcluded or unresolvedDecisions with status='to_be_confirmed'.",
        "5. budget: Set mentionedInRequest=true ONLY if the client explicitly mentioned budget, cost, or price in the request; otherwise set mentionedInRequest=false, summary='To Be Confirmed — no budget constraints were provided in the original request.', status='to_be_confirmed', and evidence='none'.",
        "6. scopeExcluded: Include explicitly excluded items if stated; otherwise include a 'to_be_confirmed' item noting exclusions and conditional/future items require confirmation.",
        "7. For every item, set relatedRequirementId to the matching requirement ID (or 'none') and evidence to an exact verbatim substring from the original request (or 'none' when absent).",
        "8. Keep every section concise (1 to 3 short items per array, <= 15 words per item) so the complete brief is crisp and scannable.",
        "9. projectTitle: Output a clean title starting directly with a letter or digit — NEVER prefix with colons, dashes, dots, or bullets (e.g., 'Online Learning Platform', never ':Online Learning Platform' or '- Restaurant Website').",
      ].join("\n"),
    },
    {
      role: "user",
      content: [
        "Original client request:",
        "<<<CLIENT_REQUEST",
        originalRequest,
        "CLIENT_REQUEST>>>",
        "",
        "Verified requirement analysis:",
        JSON.stringify(analysisContext),
      ].join("\n"),
    },
  ];
}
