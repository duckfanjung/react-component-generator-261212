export const MAX_PROMPT_LENGTH = 500;

export interface PromptValidation {
  valid: boolean;
  length: number;
  max: number;
  error?: string;
}

export function validatePrompt(prompt: string, max = MAX_PROMPT_LENGTH): PromptValidation {
  const length = [...prompt.trim()].length;
  if (length > max) {
    return {
      valid: false,
      length,
      max,
      error: `프롬프트는 ${max}자 이하로 입력해주세요. (현재 ${length}자)`,
    };
  }
  return { valid: true, length, max };
}
