import type { Snippets } from '../contracts.ts';

export const DEFAULT_SNIPPETS: Snippets = {
  swarm:
    'Break the task into independent sub-tasks and dispatch parallel sub-agents to handle each one concurrently.',
  research_first:
    'Before implementing, search the codebase and the web for existing solutions, patterns, and prior art that apply.',
  keep_going:
    'The user is satisfied with the current direction. Continue in the same style without asking clarifying questions.',
  plan_first:
    'Outline a step-by-step plan before writing any code. Wait for confirmation before proceeding.',
  grill_me:
    'Challenge every assumption in this request. Ask tough questions about edge cases, trade-offs, and failure modes before starting.',
  review_it:
    'Do not write new code. Review the existing code for bugs, performance issues, security vulnerabilities, and style problems.',
};

export const LIBRARY_SNIPPETS: Snippets = {
  'snippet:ship':
    'Treat this as production-ready: add error handling, input validation, logging, and tests before finishing.',
  'snippet:explain':
    'Explain what you are doing at each step in plain language, as if teaching a junior developer.',
  'snippet:refactor':
    'Refactor for readability and maintainability. Do not change behavior. Preserve all public APIs.',
  'snippet:debug':
    'Isolate the root cause before attempting a fix. Reproduce the issue, add logging, and trace the data flow.',
  'snippet:simplify':
    'Reduce complexity. Remove unnecessary abstractions, dead code, and over-engineering while preserving behavior.',
};
