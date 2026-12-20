const makeStages = (skill, level, goal, weeks) => {
  const subject = skill.trim();
  const levelLabel = level[0].toUpperCase() + level.slice(1);
  return [
    { title: "Understand the foundations", description: `Build a clear ${levelLabel.toLowerCase()}-level foundation in ${subject}.`, tasks: [
      { title: `List the core concepts in ${subject}`, description: "Create a short checklist of the concepts you need to understand." },
      { title: "Study the fundamentals", description: "Use a trusted tutorial, book or a SkillOra learning partner." },
      { title: "Explain the basics in your own words", description: "Write a short summary to check your understanding." },
    ]},
    { title: "Practice with guided exercises", description: "Turn concepts into repeatable practice.", tasks: [
      { title: "Complete three focused exercises", description: "Start small and increase difficulty gradually." },
      { title: "Ask a peer or teacher for feedback", description: "Use a SkillOra session to resolve difficult concepts." },
      { title: "Review mistakes and retry", description: "Record what went wrong and how you corrected it." },
    ]},
    { title: "Apply the skill", description: `Use ${subject} in a practical task related to your goal: ${goal}.`, tasks: [
      { title: "Choose a small practical project", description: "Pick a realistic task that demonstrates the skill." },
      { title: "Build or complete the project", description: "Document decisions and the steps you took." },
      { title: "Share the result and collect feedback", description: "Ask another learner or teacher to review your work." },
    ]},
    { title: "Review and demonstrate progress", description: "Consolidate learning and plan the next level.", tasks: [
      { title: "Revisit weak areas", description: "Use your notes and feedback to focus your revision." },
      { title: "Complete a self-check", description: "Try a short assessment without looking at notes." },
      { title: "Write your next learning goal", description: "Decide what you want to learn or build next." },
    ]},
  ];
};

const generateRoadmap = async ({ skill, level, goal, weeks }) => {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return { stages: makeStages(skill, level, goal, weeks), source: "built-in" };

  try {
    const response = await fetch(process.env.OPENAI_API_URL || "https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: "Create a realistic learning roadmap. Return JSON only: {stages:[{title,description,tasks:[{title,description}]}]}. Exactly 4 stages, 2-4 actionable tasks per stage. No unsafe or impossible claims." },
          { role: "user", content: JSON.stringify({ skill, currentLevel: level, goal, targetWeeks: weeks }) },
        ],
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(`Roadmap provider returned ${response.status}`);
    const payload = await response.json();
    const parsed = JSON.parse(payload.choices?.[0]?.message?.content || "{}");
    if (!Array.isArray(parsed.stages) || parsed.stages.length < 2) throw new Error("Invalid roadmap response");
    const stages = parsed.stages.slice(0, 6).map((stage) => ({
      title: String(stage.title || "Learning stage").slice(0, 160),
      description: String(stage.description || "").slice(0, 1000),
      tasks: (Array.isArray(stage.tasks) ? stage.tasks : []).slice(0, 5).map((task) => ({ title: String(task.title || "Practice").slice(0, 160), description: String(task.description || "").slice(0, 1000) })),
    })).filter((stage) => stage.tasks.length);
    if (!stages.length) throw new Error("No valid stages generated");
    return { stages, source: "ai" };
  } catch (error) {
    console.warn("AI roadmap unavailable; using built-in roadmap:", error.message);
    return { stages: makeStages(skill, level, goal, weeks), source: "built-in" };
  }
};

module.exports = { generateRoadmap };
