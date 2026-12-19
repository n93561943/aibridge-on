import {
  BlockNoteSchema,
  createCodeBlockSpec,
  createHeadingBlockSpec,
  createQuoteBlockSpec,
  defaultBlockSpecs,
  defaultStyleSpecs,
} from "@blocknote/core";
import { codeBlockOptions } from "@blocknote/code-block";

/**
 * 블로그형 게시판(AI소식, F-18) 글쓰기 스키마: 게시판 스키마 + 소제목(제목 1·2)·인용.
 * 글 제목이 h1이므로 화면에서는 h2·h3로 그린다(차시 본문과 같은 규칙).
 * lib/board/content.ts의 BLOG_EXTRA_BLOCK_TYPES·BLOG_HEADING_LEVELS와 같게 유지한다.
 */
export const blogSchema = BlockNoteSchema.create({
  blockSpecs: {
    paragraph: defaultBlockSpecs.paragraph,
    heading: createHeadingBlockSpec({
      levels: [1, 2],
      defaultLevel: 1,
      allowToggleHeadings: false,
    }),
    quote: createQuoteBlockSpec(),
    bulletListItem: defaultBlockSpecs.bulletListItem,
    numberedListItem: defaultBlockSpecs.numberedListItem,
    codeBlock: createCodeBlockSpec({ ...codeBlockOptions, defaultLanguage: "python" }),
    image: defaultBlockSpecs.image,
  },
  styleSpecs: {
    bold: defaultStyleSpecs.bold,
    code: defaultStyleSpecs.code,
  },
});
