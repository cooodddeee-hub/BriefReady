import { z } from "zod";
import type { AnalyzeResponse } from "./analyze.js";
import type { MultiSourceAnalyzeResponse } from "./multiSourceAnalysis.js";

export const ProjectTypeSchema = z.enum([
  "website",
  "ecommerce",
  "mobile_application",
  "api_backend",
  "general_software",
  "other",
]);
export type ProjectType = z.infer<typeof ProjectTypeSchema>;

export const DecisionPrioritySchema = z.enum(["high", "medium", "low"]);
export const DecisionEvidenceAssessmentSchema = z.enum([
  "evidence_identified",
  "partially_specified",
  "needs_clarification",
  "not_identified",
]);
export type DecisionEvidenceAssessment = z.infer<typeof DecisionEvidenceAssessmentSchema>;

export const DecisionReviewStatusSchema = z.enum([
  "pending_review",
  "confirmed_sufficiently_specified",
  "confirmed_partially_specified",
  "needs_clarification",
  "not_applicable",
]);
export type DecisionReviewStatus = z.infer<typeof DecisionReviewStatusSchema>;

export const ProjectDecisionDefinitionSchema = z.object({
  id: z.string().min(1).max(100),
  title: z.string().min(1).max(160),
  description: z.string().min(1).max(500),
  priority: DecisionPrioritySchema,
  matchTerms: z.array(z.string().min(2).max(100)).min(1).max(20),
}).strict();
export type ProjectDecisionDefinition = z.infer<typeof ProjectDecisionDefinitionSchema>;

export const ReadinessEvidenceReferenceSchema = z.object({
  findingId: z.string().min(1).max(100),
  sourceId: z.string().min(1).max(100).nullable(),
  sourceLabel: z.string().min(1).max(100),
  findingTitle: z.string().min(1).max(300),
  proposedClassification: z.enum(["confirmed", "unclear", "missing", "unverified"]),
  evidence: z.string().max(10_000).nullable(),
  evidenceContext: z.string().max(10_000).nullable(),
  evidenceStatus: z.enum([
    "verified",
    "context_matched",
    "partial_context",
    "unverified",
    "not_applicable",
  ]),
  relatedRelationshipKinds: z.array(z.enum(["consistent", "conflict", "needs_review"])).max(10),
  matchedTerms: z.array(z.string().min(1).max(100)).min(1).max(20),
}).strict();
export type ReadinessEvidenceReference = z.infer<typeof ReadinessEvidenceReferenceSchema>;

export const ProjectDecisionAssessmentSchema = z.object({
  decision: ProjectDecisionDefinitionSchema,
  evidenceAssessment: DecisionEvidenceAssessmentSchema,
  reviewStatus: DecisionReviewStatusSchema,
  evidenceReferences: z.array(ReadinessEvidenceReferenceSchema).max(100),
  requiresHumanReview: z.literal(true),
}).strict();
export type ProjectDecisionAssessment = z.infer<typeof ProjectDecisionAssessmentSchema>;

export const ProjectReadinessSummarySchema = z.object({
  projectType: ProjectTypeSchema,
  score: z.number().int().min(0).max(100).nullable(),
  pointsEarned: z.number().min(0),
  applicableDecisionCount: z.number().int().nonnegative(),
  reviewedDecisionCount: z.number().int().nonnegative(),
  pendingDecisionCount: z.number().int().nonnegative(),
  notApplicableDecisionCount: z.number().int().nonnegative(),
  isProvisional: z.boolean(),
  decisions: z.array(ProjectDecisionAssessmentSchema).max(100),
}).strict();
export type ProjectReadinessSummary = z.infer<typeof ProjectReadinessSummarySchema>;

export const PROJECT_TYPE_OPTIONS: readonly { id: ProjectType; label: string }[] = [
  { id: "website", label: "Website / Web Application" },
  { id: "ecommerce", label: "E-commerce" },
  { id: "mobile_application", label: "Mobile Application" },
  { id: "api_backend", label: "API / Backend System" },
  { id: "general_software", label: "General Software Project" },
  { id: "other", label: "Other" },
];

function decision(
  id: string,
  title: string,
  description: string,
  priority: ProjectDecisionDefinition["priority"],
  ...matchTerms: string[]
): ProjectDecisionDefinition {
  return { id, title, description, priority, matchTerms };
}

const generalDecisions = [
  decision("objectives", "Project objectives", "What the project should achieve.", "high", "project objective", "project goal", "business goal", "purpose"),
  decision("target_users", "Target users", "Who will use or benefit from the project.", "high", "target audience", "target users", "intended users", "customer group"),
  decision("core_functionality", "Core functionality", "The essential behavior and features in scope.", "high", "core functionality", "key features", "main features", "required functionality"),
  decision("deliverables", "Deliverables", "What the project team is expected to deliver.", "high", "deliverable", "handover", "source code", "training"),
  decision("constraints", "Constraints", "Known technical, operational, or policy limits.", "medium", "constraint", "must not", "cannot", "restriction"),
  decision("integrations", "Integrations", "External services or systems the project must connect to.", "medium", "integration", "third-party", "payment provider", "external service"),
  decision("timeline", "Timeline", "Target dates, milestones, and delivery expectations.", "high", "timeline", "deadline", "launch date", "within weeks"),
  decision("budget", "Budget", "The budget range or commercial limit.", "high", "budget", "project cost", "spend limit", "price range"),
  decision("acceptance_criteria", "Acceptance criteria", "How the client will decide the work is complete.", "high", "acceptance criteria", "success criteria", "done when", "completion criteria"),
  decision("deployment", "Deployment", "Where and how the completed system will be released.", "medium", "deployment", "hosting", "production environment", "app store"),
] as const;

const projectDecisionMaps = {
  website: [
    decision("target_audience", "Target audience", "Who the website is for and what visitors need.", "high", "target audience", "target users", "intended users", "customer group"),
    decision("pages", "Required pages", "The pages and navigation that belong in the site.", "high", "required pages", "site pages", "landing page", "home page", "portfolio page", "about page", "about us page", "services page", "contact page"),
    decision("features", "Features and functionality", "What visitors and administrators can do.", "high", "features", "functionality", "contact form", "registration", "dashboard", "booking"),
    decision("design", "Design expectations", "The visual direction, references, and accessibility expectations.", "medium", "design expectations", "visual design", "look and feel", "modern design", "brand style"),
    decision("content", "Content and assets", "Who supplies text, images, brand assets, and other content.", "medium", "website content", "content copy", "website copy", "photography", "photography assets", "photographs", "photo assets", "image assets", "brand assets", "content assets"),
    decision("roles", "User roles and permissions", "Which user types exist and what each can access.", "medium", "user roles", "permissions", "admin access", "administrator"),
    decision("integrations", "Integrations", "External services the website must connect to.", "medium", "analytics integration", "web analytics", "google analytics", "analytics service", "payment integration", "payment provider", "email integration", "email service", "third-party integration", "external service integration"),
    decision("responsive", "Responsive requirements", "Expected behavior across phones, tablets, and desktop screens.", "high", "mobile-friendly", "responsive", "mobile devices", "tablet layout"),
    decision("hosting", "Hosting and deployment", "Hosting, domain, deployment ownership, and environment.", "medium", "hosting", "deployment", "domain", "production environment"),
    decision("timeline", "Timeline", "Target launch date and any important milestones.", "high", "timeline", "deadline", "launch date", "within weeks"),
    decision("budget", "Budget", "Budget range or spending limit.", "high", "budget", "project cost", "spend limit", "price range"),
    decision("acceptance", "Acceptance criteria", "The checks the client will use to accept the website.", "high", "acceptance criteria", "success criteria", "done when", "completion criteria"),
  ],
  ecommerce: [
    decision("catalogue", "Product catalogue", "Products, variants, categories, and catalogue ownership.", "high", "product catalogue", "product catalog", "product variants", "product listings"),
    decision("cart", "Shopping cart and checkout", "Cart behavior and checkout steps.", "high", "shopping cart", "checkout", "cart"),
    decision("payments", "Payment methods", "Payment methods, providers, and any prohibited methods.", "high", "payment methods", "payment provider", "online payments", "payment gateway"),
    decision("shipping", "Shipping", "Shipping regions, rates, and fulfilment expectations.", "high", "shipping", "delivery regions", "shipping rates", "fulfilment"),
    decision("taxes", "Taxes", "Tax calculation and responsibility.", "medium", "tax calculation", "sales tax", "taxes"),
    decision("inventory", "Inventory", "Stock tracking and inventory management.", "medium", "inventory", "stock tracking", "stock management"),
    decision("accounts", "Customer accounts", "Customer registration, sign-in, and account features.", "medium", "customer accounts", "customer registration", "user accounts", "sign in"),
    decision("orders", "Order management", "Order status, notifications, refunds, and administration.", "high", "order management", "order status", "refunds", "order notifications"),
    decision("admin", "Admin functionality", "Administrative access and operational tasks.", "high", "admin functionality", "administrator", "admin dashboard", "admin access"),
    decision("integrations", "Integrations", "External systems such as payment, shipping, or accounting services.", "medium", "integrations", "payment provider", "shipping provider", "third-party"),
    decision("hosting", "Hosting and deployment", "Hosting, domain, and release responsibilities.", "medium", "hosting", "deployment", "domain", "production environment"),
  ],
  mobile_application: [
    decision("platforms", "Target platforms", "iOS, Android, or both, including supported versions.", "high", "ios", "android", "target platforms", "mobile platforms"),
    decision("accounts", "User accounts", "Registration, sign-in, account recovery, and profile behavior.", "high", "user accounts", "registration", "sign in", "password reset"),
    decision("functionality", "Core functionality", "The app's primary user flows and features.", "high", "core functionality", "key features", "main features", "user flows"),
    decision("notifications", "Notifications", "Push or in-app notification behavior and permissions.", "medium", "push notifications", "notifications", "alerts"),
    decision("permissions", "Device permissions", "Access to camera, location, contacts, or other device capabilities.", "medium", "device permissions", "camera access", "location access", "contacts access"),
    decision("offline", "Offline behavior", "Which functions work without a network connection.", "medium", "offline behavior", "offline access", "without internet"),
    decision("integrations", "API integrations", "External APIs and services the app depends on.", "medium", "api integration", "external api", "third-party"),
    decision("backend", "Backend requirements", "Data, identity, and server behavior required by the app.", "high", "backend requirements", "server-side", "data storage", "authentication"),
    decision("distribution", "App-store distribution", "Developer accounts, store release, and review responsibilities.", "medium", "app store", "play store", "store distribution", "store release"),
  ],
  api_backend: [
    decision("functionality", "API functionality", "The business operations the API must support.", "high", "api functionality", "api behavior", "backend functionality", "business operations"),
    decision("endpoints", "Endpoints and resources", "Resources, operations, and expected request/response behavior.", "high", "api endpoints", "endpoints", "resources", "request and response"),
    decision("authentication", "Authentication", "How callers prove their identity.", "high", "authentication", "api key", "sign in"),
    decision("authorization", "Authorization", "What authenticated callers are allowed to do.", "high", "authorization", "access control", "permissions", "roles"),
    decision("data_models", "Data models", "Data structures, ownership, and lifecycle requirements.", "high", "data model", "data schema", "database records", "data storage"),
    decision("integrations", "Integrations", "Other systems and services the backend must connect to.", "medium", "integrations", "external api", "third-party", "webhook"),
    decision("performance", "Performance", "Latency, throughput, and load expectations.", "medium", "performance requirements", "response time", "throughput", "concurrent requests"),
    decision("security", "Security requirements", "Data protection, threat controls, and compliance expectations.", "high", "security requirements", "encryption", "compliance", "data protection"),
    decision("hosting", "Hosting and deployment", "Runtime, hosting, environments, and release ownership.", "medium", "hosting", "deployment", "cloud environment", "production environment"),
    decision("documentation", "API documentation", "Documentation format and maintenance expectations.", "medium", "api documentation", "openapi", "swagger", "developer documentation"),
  ],
  general_software: generalDecisions,
  other: generalDecisions.map((item) => ({ ...item, id: `other.${item.id}` })),
} satisfies Record<ProjectType, readonly ProjectDecisionDefinition[]>;

export function getProjectDecisionMap(projectType: ProjectType): readonly ProjectDecisionDefinition[] {
  return projectDecisionMaps[projectType];
}

export interface ReadinessFindingInput {
  id: string;
  sourceId: string | null;
  sourceLabel: string;
  title: string;
  description: string;
  proposedClassification: ReadinessEvidenceReference["proposedClassification"];
  evidence: string | null;
  evidenceContext: string | null;
  evidenceStatus: ReadinessEvidenceReference["evidenceStatus"];
  relatedRelationshipKinds: ReadinessEvidenceReference["relatedRelationshipKinds"];
}

export type ReadinessAnalysisInput =
  | { kind: "single"; analysis: AnalyzeResponse }
  | { kind: "multi"; analysis: MultiSourceAnalyzeResponse };

export function collectReadinessFindings(input: ReadinessAnalysisInput): ReadinessFindingInput[] {
  if (input.kind === "multi") {
    const sourceById = new Map(input.analysis.sources.map((source) => [source.sourceId, source]));
    const relationshipKindsByFinding = new Map<string, ReadinessEvidenceReference["relatedRelationshipKinds"]>();
    for (const relationship of input.analysis.relationships) {
      for (const id of relationship.findingIds) {
        relationshipKindsByFinding.set(id, [...(relationshipKindsByFinding.get(id) ?? []), relationship.kind]);
      }
    }
    return input.analysis.findings.map((finding) => ({
      id: finding.id,
      sourceId: finding.sourceId,
      sourceLabel: sourceById.get(finding.sourceId)?.label ?? "Submitted source",
      title: finding.title,
      description: finding.description,
      proposedClassification: finding.proposedClassification,
      evidence: finding.evidence,
      evidenceContext: finding.evidenceContext,
      evidenceStatus: finding.evidenceStatus,
      relatedRelationshipKinds: relationshipKindsByFinding.get(finding.id) ?? [],
    }));
  }

  const analysis = input.analysis;
  return [
    ...analysis.confirmed.map((finding) => ({ ...finding, proposedClassification: "confirmed" as const, sourceId: null, sourceLabel: "Original client request", evidenceContext: finding.evidence, evidenceStatus: "verified" as const, relatedRelationshipKinds: [] as const })),
    ...analysis.unclear.map((finding) => ({ ...finding, proposedClassification: "unclear" as const, sourceId: null, sourceLabel: "Original client request", evidenceContext: finding.evidence, evidenceStatus: "verified" as const, relatedRelationshipKinds: [] as const })),
    ...analysis.missing.map((finding) => ({ ...finding, proposedClassification: "missing" as const, sourceId: null, sourceLabel: "Original client request", evidenceContext: null, evidenceStatus: "not_applicable" as const, relatedRelationshipKinds: [] as const })),
    ...analysis.needsReview.map((finding) => ({ ...finding, proposedClassification: "unverified" as const, sourceId: null, sourceLabel: "Original client request", evidenceContext: null, evidenceStatus: "unverified" as const, relatedRelationshipKinds: [] as const })),
  ].map((finding) => ({
    id: finding.id,
    sourceId: finding.sourceId,
    sourceLabel: finding.sourceLabel,
    title: finding.title,
    description: finding.description,
    proposedClassification: finding.proposedClassification,
    evidence: finding.evidence,
    evidenceContext: finding.evidenceContext,
    evidenceStatus: finding.evidenceStatus,
    relatedRelationshipKinds: [...finding.relatedRelationshipKinds],
  }));
}

function normalizeForMatch(text: string): string {
  return text.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/gu, " ");
}

const WEBSITE_PAGE_TITLES = new Set(["home", "homepage", "portfolio", "about", "about us", "services", "contact"]);

function matchDecisionFinding(
  decision: ProjectDecisionDefinition,
  finding: ReadinessFindingInput,
): string[] {
  const matchText = normalizeForMatch(`${finding.title} ${finding.description} ${finding.evidence ?? ""}`);
  const paddedText = ` ${matchText} `;
  const matchedTerms = decision.matchTerms.filter((term) => {
    const normalizedTerm = normalizeForMatch(term);
    return normalizedTerm.length > 0 && paddedText.includes(` ${normalizedTerm} `);
  });

  // Page titles are often atomic labels ("Home", "Portfolio") rather than
  // phrases ending in "page". Accept only an exact finding-title match here.
  if (decision.id === "pages" && decision.title === "Required pages") {
    const normalizedTitle = normalizeForMatch(finding.title).replace(/\s+page$/u, "").trim();
    if (WEBSITE_PAGE_TITLES.has(normalizedTitle)) {
      matchedTerms.push(`page title: ${normalizedTitle}`);
    }
  }
  return [...new Set(matchedTerms)];
}

export function assessProjectReadiness(
  projectType: ProjectType,
  findings: readonly ReadinessFindingInput[],
  reviews: Readonly<Record<string, DecisionReviewStatus>> = {},
): ProjectReadinessSummary {
  const uniqueFindings = [...new Map(findings.map((finding) => [finding.id, finding])).values()];
  const decisions = getProjectDecisionMap(projectType).map((definition) => {
    const evidenceReferences = uniqueFindings.flatMap((finding) => {
      const matchedTerms = matchDecisionFinding(definition, finding);
      if (matchedTerms.length === 0) return [];
      return [{
        findingId: finding.id,
        sourceId: finding.sourceId,
        sourceLabel: finding.sourceLabel,
        findingTitle: finding.title,
        proposedClassification: finding.proposedClassification,
        evidence: finding.evidence,
        evidenceContext: finding.evidenceContext,
        evidenceStatus: finding.evidenceStatus,
        relatedRelationshipKinds: finding.relatedRelationshipKinds,
        matchedTerms,
      }];
    });
    let evidenceAssessment: DecisionEvidenceAssessment = "not_identified";
    if (evidenceReferences.length > 0) {
      if (evidenceReferences.some((reference) => reference.proposedClassification === "missing" || reference.proposedClassification === "unverified" || reference.evidenceStatus === "unverified" || reference.relatedRelationshipKinds.some((kind) => kind === "conflict" || kind === "needs_review"))) {
        evidenceAssessment = "needs_clarification";
      } else if (
        definition.id === "content" ||
        evidenceReferences.some((reference) => reference.proposedClassification === "unclear")
      ) {
        // Content/assets is intentionally a broad website decision area. Finding
        // one supplied asset type does not establish that all content is ready.
        evidenceAssessment = "partially_specified";
      } else {
        evidenceAssessment = "evidence_identified";
      }
    }
    return {
      decision: definition,
      evidenceAssessment,
      reviewStatus: reviews[definition.id] ?? "pending_review",
      evidenceReferences,
      requiresHumanReview: true as const,
    };
  });

  const applicable = decisions.filter((item) => item.reviewStatus !== "not_applicable");
  const pointsEarned = applicable.reduce((sum, item) => {
    if (item.reviewStatus === "confirmed_sufficiently_specified") return sum + 1;
    if (item.reviewStatus === "confirmed_partially_specified") return sum + 0.5;
    return sum;
  }, 0);
  const pendingDecisionCount = decisions.filter((item) => item.reviewStatus === "pending_review").length;
  const notApplicableDecisionCount = decisions.filter((item) => item.reviewStatus === "not_applicable").length;
  const reviewedDecisionCount = decisions.filter((item) => item.reviewStatus !== "pending_review" && item.reviewStatus !== "not_applicable").length;
  const applicableDecisionCount = applicable.length;
  const summary = {
    projectType,
    score: applicableDecisionCount === 0 ? null : Math.round((pointsEarned / applicableDecisionCount) * 100),
    pointsEarned,
    applicableDecisionCount,
    reviewedDecisionCount,
    pendingDecisionCount,
    notApplicableDecisionCount,
    isProvisional: pendingDecisionCount > 0,
    decisions,
  };
  return ProjectReadinessSummarySchema.parse(summary);
}
