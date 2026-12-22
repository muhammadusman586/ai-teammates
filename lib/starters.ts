export const JOB_PRESETS: Record<string, string> = {
  "Research assistant":
    "Answer briefly, cite sources, and ask before running anything destructive.",
  "Code reviewer":
    "Point out bugs, security issues, and unclear code first. Suggest concrete fixes and skip style nitpicks.",
  "Writing editor":
    "Tighten wording and fix grammar while keeping my voice. Explain big changes in one line each.",
  Tutor:
    "Explain step by step with simple examples. Ask a quick question to check I understood before moving on.",
}

export const TEAMMATES = [
  {
    id: "ada",
    name: "Ada",
    job: "Project planner",
    instructions:
      "Turn every goal into short steps. Put the riskiest one first and ask before you assume.",
  },
  {
    id: "rex",
    name: "Rex",
    job: "Software engineer",
    instructions:
      "Write small scripts and test them before you reply. Explain each one in two sentences.",
  },
  {
    id: "mia",
    name: "Mia",
    job: "Data analyst",
    instructions:
      "Work in Python. Show the main number first, then how you got it, and flag anything that looks off.",
  },
  {
    id: "juno",
    name: "Juno",
    job: "Writing editor",
    instructions: JOB_PRESETS["Writing editor"],
  },
  {
    id: "otto",
    name: "Otto",
    job: "Code reviewer",
    instructions: JOB_PRESETS["Code reviewer"],
  },
  {
    id: "lena",
    name: "Lena",
    job: "Tutor",
    instructions: JOB_PRESETS.Tutor,
  },
].map((t) => ({ ...t, avatar: t.name }))

export type Teammate = (typeof TEAMMATES)[number]

type Param = string | string[] | undefined

export function findTeammate(id: Param) {
  return TEAMMATES.find((t) => t.id === id)
}

export function hireRedirect(page: string, hire: Param, signedIn: boolean) {
  if (hire === undefined) return undefined
  const teammate = findTeammate(hire)
  const home = teammate ? `/?hire=${teammate.id}` : "/"
  if (signedIn) return home
  return teammate ? `${page}?redirect_url=${encodeURIComponent(home)}` : page
}

const TASKS = {
  code: [
    "Review this function for bugs and edge cases:\n\n",
    "Explain what this code does, line by line:\n\n",
    "Write unit tests for this function:\n\n",
  ],
  writing: [
    "Tighten this paragraph without changing my voice:\n\n",
    "Rewrite this email so it sounds friendlier:\n\n",
    "Give me three stronger opening lines for this:\n\n",
  ],
  tutor: [
    "Explain recursion with a simple example",
    "Quiz me on SQL joins, one question at a time",
    "Teach me how compound interest works",
  ],
  data: [
    "Find the average and any outliers in these numbers:\n\n",
    "Make sample sales data and show me the monthly trend",
    "Turn this list into a table with totals:\n\n",
  ],
  planning: [
    "Break this goal into steps:\n\n",
    "Plan a two-week project to launch a small app",
    "What could go wrong with this plan?\n\n",
  ],
  research: [
    "Compare SQL and NoSQL for a small app",
    "List the pros and cons of remote work",
    "What should I ask before choosing a database?",
  ],
  general: [
    "What can you help me with?",
    "Summarize this in three bullets:\n\n",
    "Help me plan my week",
  ],
}

function kindOf(job: string): keyof typeof TASKS {
  const text = job.toLowerCase()
  if (/(code|review|develop|engineer|program)/.test(text)) return "code"
  if (/(writ|edit|copy|proofread)/.test(text)) return "writing"
  if (/(tutor|teach|coach|learn)/.test(text)) return "tutor"
  if (/data/.test(text)) return "data"
  if (/plan/.test(text)) return "planning"
  if (/(research|analy)/.test(text)) return "research"
  return "general"
}

export function examplesFor(job: string) {
  return TASKS[kindOf(job)]
}

type Member = { chatId: string; name: string; avatar: string; job: string }

export function pickStarters(team: Member[], count = 3) {
  const picks: {
    chatId: string
    name: string
    avatar: string
    text: string
  }[] = []
  const seen = new Set<string>()
  for (let round = 0; picks.length < count && round < 3; round++) {
    for (const member of team) {
      if (picks.length >= count) break
      const text = examplesFor(member.job)[round]
      if (!text || seen.has(text)) continue
      seen.add(text)
      picks.push({
        chatId: member.chatId,
        name: member.name,
        avatar: member.avatar,
        text,
      })
    }
  }
  return picks
}

export function draftHref(chatId: string, text: string) {
  return `/chats/${chatId}?draft=${encodeURIComponent(text)}`
}

export const DRAFT_LIMIT = 500

export function readDraft(value: string | string[] | undefined) {
  return typeof value === "string" && value
    ? value.slice(0, DRAFT_LIMIT)
    : undefined
}

export function once<A extends unknown[], R>(fn: (...args: A) => Promise<R>) {
  let running = false
  return async (...args: A) => {
    if (running) return undefined
    running = true
    try {
      return await fn(...args)
    } finally {
      running = false
    }
  }
}
