const isSnakeCase = (str) => /^[a-z]+(_[a-z]+)*$/.test(str);

const validateRoadmap = (data) => {
  const errors = [];

  if (!data || typeof data !== "object") {
    return { isValid: false, errors: ["Response is not an object"] };
  }

  if (!data.title || typeof data.title !== "string") {
    errors.push("Missing or invalid title");
  }

  if (!Array.isArray(data.steps) || data.steps.length === 0) {
    errors.push("Steps must be a non-empty array");
  }

  const seenTopicIds = new Set();

  data.steps?.forEach((step, index) => {
    if (step.stepOrder !== index + 1) {
      errors.push(`Invalid stepOrder at step ${index + 1}`);
    }

    if (!Array.isArray(step.topics)) {
      errors.push(`Topics must be an array at step ${step.stepOrder}`);
      return;
    }

    if (step.topics.length < 1 || step.topics.length > 10) {
      errors.push(
        `Step ${step.stepOrder} must have 1-10 topics`
      );
    }

    step.topics.forEach((topic) => {
      if (!topic.topicId) {
        errors.push(`Missing topicId at step ${step.stepOrder}`);
      }

      if (!topic.title || typeof topic.title !== "string") {
        errors.push(`Invalid title for topicId: ${topic.topicId}`);
      }

      if (seenTopicIds.has(topic.topicId)) {
        errors.push(`Duplicate topicId: ${topic.topicId}`);
      }

      seenTopicIds.add(topic.topicId);
    });
  });

  return {
    isValid: errors.length === 0,
    errors,
  };
};

module.exports = { validateRoadmap };
