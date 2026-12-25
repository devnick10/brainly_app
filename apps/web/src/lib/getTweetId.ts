export const getTweetId = (input: string): string | null => {
  const match = input.match(
    /(?:^|[/.@])(?:x|twitter)\.com\/(?:[^"'<>\s?/#]+\/)*status\/(\d+)/i,
  );

  return match?.[1] ?? null;
};
