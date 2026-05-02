const classifyVideo = (video) => {
  const title = video.title.toLowerCase();
  const description = video.description.toLowerCase();
  const durationSeconds = video.durationSeconds;

  let category = "conceptual"; // default

  

  // 🟢 VISUAL Detection
  if (
    title.includes("animated") ||
    title.includes("animation") ||
    title.includes("visual") ||
    title.includes("overview") ||
    title.includes("explainer") ||
    description.includes("animation")
  ) {
    category = "visual";
  }

  // 🟢 HANDS-ON Detection
  else if (
    title.includes("demo") ||
    title.includes("hands-on") ||
    title.includes("project") ||
    title.includes("tutorial") ||
    title.includes("build") ||
    title.includes("lab") ||
    description.includes("follow along") ||
    description.includes("step by step") ||
    description.includes("practical")
  ) {
    category = "hands-on";
  }

  // 🟢 CONCEPTUAL Detection
  else if (
    title.includes("explained") ||
    title.includes("introduction") ||
    title.includes("what is") ||
    title.includes("theory") ||
    title.includes("concepts") ||
    description.includes("conceptual")
  ) {
    category = "conceptual";
  }

  return category;
};

module.exports = { classifyVideo };
