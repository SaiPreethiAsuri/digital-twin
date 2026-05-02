/**
 * Keyword Mapper Utility
 * Maps specific, granular topics to broader search keywords to optimize caching.
 */

const KEYWORD_MAP = {
  // PROMPT ENGINEERING
  "what_is_prompt_engineering": "Prompt Engineering Fundamentals",
  "prompt_design_principles": "Prompt Engineering Principles",
  "chain_of_thought_prompting": "Chain of Thought Prompting Analysis",
  "zero_shot_prompting": "Prompt Engineering Techniques",
  "few_shot_prompting": "Prompt Engineering Techniques",
  
  // AI & ARCHITECTURE
  "agentic_workflows": "AI Agentic Workflows",
  "vector_databases": "Vector Database Architecture",
  "rag_implementation": "RAG AI Implementation",
  
  // MATH & BASICS
  "linear_algebra": "Linear Algebra for Machine Learning",
  "matrix_multiplication": "Linear Algebra Basics",
  "probability_theory": "Probability and Statistics for AI",
  
  // PROGRAMMING
  "javascript_async": "Javascript Asynchronous Programming",
  "react_hooks_deep_dive": "React Hooks Advanced Patterns"
};

/**
 * Normalizes a topicId or topicTitle into a cacheable keyword.
 * @param {string} topicId 
 * @param {string} topicTitle 
 * @returns {string} The normalized keyword.
 */
const getSearchKeyword = (topicId, topicTitle) => {
  // 1. Check direct ID mapping first
  if (KEYWORD_MAP[topicId]) return KEYWORD_MAP[topicId];
  
  // 2. Fallback to title cleaning
  if (topicTitle) {
      const cleanTitle = topicTitle
        .toLowerCase()
        .replace(/tutorial|guide|course|overview|2024|2025|beginner|advanced/ig, '')
        .trim();
      return cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1);
  }
  
  return topicId || "General Topic";
};

module.exports = { getSearchKeyword };
