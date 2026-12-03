"use client";

import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";

interface MarkdownPreviewProps {
  content: string | null | undefined;
  emptyText?: string;
}

export function MarkdownPreview({
  content,
  emptyText = "No content provided.",
}: MarkdownPreviewProps) {
  if (!content || content.trim().length === 0) {
    return <p className="text-sm italic text-muted">{emptyText}</p>;
  }

  return (
    <div className="prose prose-sm max-w-none text-primary [&_a]:text-accent [&_a]:underline [&_code]:rounded [&_code]:bg-elevated [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_h1]:text-base [&_h1]:font-semibold [&_h2]:text-sm [&_h2]:font-semibold [&_li]:ml-4 [&_li]:list-disc [&_p]:mb-2 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-elevated [&_pre]:p-3">
      <ReactMarkdown rehypePlugins={[rehypeSanitize]}>{content}</ReactMarkdown>
    </div>
  );
}
