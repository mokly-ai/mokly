import type { components } from "./generated/schema";

type Schemas = components["schemas"];

/** The signed-in person, their CSRF token and the workspaces they can read. */
export type Session = Schemas["SessionRead"];
/** The signed-in person. */
export type User = Schemas["User"];
/** A workspace the reader belongs to, with their role in it. */
export type Workspace = Schemas["Workspace"];
/** The plan a workspace is on. */
export type Plan = Schemas["Plan"];
/** One workspace's plan, seat usage and subscription facts. */
export type Billing = Schemas["Billing"];
/** The agent pool of the current period, its overage and the owner's limit. */
export type AgentPool = Schemas["AgentPool"];
/** One seat kind's count in use and its verified monthly unit amount. */
export type SeatUsage = Schemas["SeatUsage"];
/** The kind of seat a role occupies. */
export type SeatKind = Schemas["SeatKind"];
/** What Stripe reports about the workspace's one subscription. */
export type Subscription = Schemas["Subscription"];
/** A workspace resolved by current or retired slug. */
export type WorkspaceSlugLookup = Schemas["WorkspaceSlugLookup"];
/** A member or pending invitation of a workspace. */
export type Member = Schemas["Member"];
/** A project: one workspace, one repository and one config path. */
export type Project = Schemas["Project"];
/** A project the reader can open, through a membership or a direct grant. */
export type AccountProject = Schemas["AccountProject"];
/** A project resolved by current or retired workspace/project slugs. */
export type ProjectSlugLookup = Schemas["ProjectSlugLookup"];
/** What a project is created from: an installed repository or a CLI identity. */
export type CreateProject = Schemas["CreateProject"];
/** The input field a `slug-taken` or `slug-reserved` refusal names. */
export type SlugField = Schemas["SlugField"];
/** Direct or inherited access to one project. */
export type ProjectGrant = Schemas["ProjectGrant"];
/** API key metadata. */
export type ApiKey = Schemas["ApiKey"];
/** A created key and its one-time secret. */
export type ApiKeyCreated = Schemas["ApiKeyCreated"];
/** One scope that a credential holds. */
export type Scope = ApiKey["scopes"][number];
/** How long a new key lasts. */
export type KeyEnd = Schemas["KeyEnd"];
/** What a project key is created with. */
export type CreateProjectApiKey = Schemas["CreateProjectApiKey"];
/** What a personal key is created with. */
export type CreatePersonalApiKey = Schemas["CreatePersonalApiKey"];
/** One signed-in app: an OAuth login of the reader. */
export type OAuthLogin = Schemas["OAuthLoginView"];
/** The authorization request that the approval page sends after Allow. */
export type AuthorizationInput = Schemas["AuthorizationInput"];
/** An installed repository the GitHub App can read. */
export type Repository = Schemas["Repository"];
/** A GitHub App installation on one account. */
export type Installation = Schemas["Installation"];
/** The Mokly configurations found on an installed repository's default branch. */
export type ConfigPaths = Schemas["ConfigPaths"];
/** A branch of the project's repository, with its ready target. */
export type Branch = Schemas["Branch"];
/** A pull request of the bound repository, with its ready target. */
export type PullRequest = Schemas["PullRequest"];
/** One immutable publication attempt and what the stage can do with it. */
export type Publication = Schemas["Publication"];
/** A reference's newest attempt in any state, as its own row carries it. */
export type PublicationSummary = Schemas["PublicationSummary"];
/** The pull request one publication came from, as the publication carries it. */
export type PublicationPullRequest = Schemas["PublicationPullRequest"];
/** What a publication's comparison counted, or why it counted nothing. */
export type Changes = Schemas["Changes"];
/** One current screen of a ready publication and the views it supports. */
export type Screen = Schemas["Screen"];
/** A canonical publication link and who can open it. */
export type ShareLink = Schemas["ShareLink"];
/** A one-use catalogue grant and the publication host that consumes it. */
export type AccessGrant = Schemas["AccessGrant"];
/** One cloud build: its reference, head, state and the step it reached. */
export type Build = Schemas["Build"];
/** A build's lifecycle state. */
export type BuildState = Schemas["BuildState"];
/** The step a build is running, or the step a failure stopped in. */
export type BuildStep = Schemas["BuildStep"];
/** Why a failed or timed-out build ended. */
export type BuildFailure = Schemas["BuildFailure"];
/**
 * Why a pull request cannot build or get a view sandbox, as
 * `build-ineligible` and `view-sandbox-ineligible` name it.
 */
export type IneligibleCause = Schemas["IneligibleCause"];
/** A reference's newest build in any state, as its own row carries it. */
export type BuildSummary = Schemas["BuildSummary"];
/** One window of a build's retained log, read after a sequence. */
export type BuildLog = Schemas["BuildLog"];
/** One stored chunk of a build's log, as text the reader can show. */
export type BuildLogChunk = Schemas["BuildLogChunk"];
/** Where retained output was dropped, and how many bytes went. */
export type BuildLogElision = Schemas["BuildLogElision"];
/** A notice or resync signal sent on a project socket. */
export type LiveSignal = Schemas["ServerSignal"];
/** A stored record changed in the socket's project. */
export type LiveNotice = Extract<LiveSignal, { type: "notice" }>;
/** What a project socket sends to the others, as its kind names it. */
export type ClientEvent = Schemas["ClientEvent"];
/** The presence list, a join or a leave, sent on a project socket. */
export type PresenceSignal = Schemas["PresenceSignal"];
/** Another socket's presence event, stamped with that socket's connection. */
export type PresenceUpdate = Schemas["PresenceUpdate"];
/** A presence message of a project socket: the list's changes or an event. */
export type PresenceMessage = PresenceSignal | PresenceUpdate;
/** A presence event that a socket sends about itself. */
export type PresenceEvent = Schemas["PresenceEvent"];
/** One other socket of the project, with its last kept state. */
export type Participant = Schemas["Participant"];
/** Where a participant reads: the reference and commit, screen, viewport and scheme. */
export type PresenceLocation = Schemas["PresenceLocation"];
/** One frame of the shown screens, which a pointer, view or selection names. */
export type PresenceFrame = Schemas["PresenceFrame"];
/** A participant's pointer, by the frame nearest it. */
export type PresenceCursor = Schemas["PresenceCursor"];
/** A participant's zoom and the frame point under their stage's centre. */
export type PresenceView = Schemas["PresenceView"];
/** A participant's canvas selection: a frame, or an instance in it. */
export type PresenceSelection = Schemas["PresenceSelection"];
/** One entry of a reference's history: a publication or a build. */
export type HistoryEntry = Schemas["HistoryEntry"];
/** The result of issuing a sign-in link. */
export type MagicLinkResult = Schemas["MagicLinkResult"];
/** A provider authorization URL and the tab-scoped values that bind it. */
export type Connection = Schemas["Connection"];
/** Google's authorization URL and the tab-scoped values that bind it. */
export type GoogleConnection = Schemas["GoogleConnection"];
/** What completes Google sign-in: Google's code, its state and the verifier. */
export type GoogleCallback = Schemas["GoogleCallback"];
/** The session issued by consuming a sign-in link, with its destination. */
export type SessionIssued = Schemas["SessionIssued"];
/** What sign in's password section sends: the password and `returnTo`. */
export type PreviewSignIn = Schemas["PreviewSignIn"];
/** Which optional configuration the API has, such as the shared account. */
export type Configuration = Schemas["Configuration"];

/** The operator's short notice to every signed-in person. */
export type OperatorNotice = Schemas["OperatorNotice"];
/** One stored agent login: its agent, its kind and its state, never its secret. */
export type AgentLogin = Schemas["AgentLogin"];
/** A subscription token, an API key or an own endpoint. */
export type AgentLoginKind = Schemas["AgentLoginKind"];
/** `ready`, or `refused` once Mokly marked the login until its owner acts. */
export type AgentLoginState = Schemas["AgentLoginState"];
export type AgentBranch = Schemas["AgentBranch"];
export type AgentSessionPage = Schemas["Page_AgentSession"];
export type ScreenGrant = Schemas["ScreenGrant"];
/** What connects or replaces a member's own login, a subscription included. */
export type SetAgentLogin = Schemas["SetAgentLogin"];
/** What connects or replaces a workspace's login, which is never a subscription. */
export type SetWorkspaceAgentLogin = Schemas["SetWorkspaceAgentLogin"];

/** Workspace roles, strongest first. */
export type Role = Workspace["role"];
/** The roles a project grant may carry. */
export type GrantRole = ProjectGrant["role"];
/** Whether publications are readable by anyone with a link. */
export type Visibility = Project["visibility"];
/** The agent a login connects, as the login routes name it. */
export type LoginAgent = AgentLogin["agent"];
/** The kinds of login a workspace holds. */
export type WorkspaceLoginKind = SetWorkspaceAgentLogin["kind"];
