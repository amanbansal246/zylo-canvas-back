// ─── Shared types — Zylo Canvas API service ───────────────────────────────────
// This file is identical to the Angular frontend's canvas.ts
// except ReactNode is removed (server-side has no React dependency).

export type FieldType =
  | 'meta_title'
  | 'meta_description'
  | 'hero_title'
  | 'hero_description'
  | 'heading_h1'
  | 'heading_h2'
  | 'heading_h3'
  | 'body_content'
  | 'cta';

export interface ContentField {
  id:            string;
  type:          FieldType;
  label:         string;
  value:         string;       // plain text
  lexicalValue?: object;       // Lexical JSON
  constraint?:   string;
}

export interface PageContent {
  id:          string;
  pageNumber:  number;
  pageTitle:   string;
  fields:      ContentField[];
}

export interface SitemapSection {
  pageTitle: string;
  items:     string[];
}

export interface BusinessBrief {
  businessName: string;
  industry:     string;
  sitemap:      string[];
  briefSummary: string;
}

export interface PageInput {
  activePage:        string;
  primaryKeywords:   string;
  secondaryKeywords: string;
  copywritingType:   string;
  copywriting:       string;
  pointOfView?:      string;
  pageContent?:      string;
  customerAction?:   string;
}

export interface CanvasOrder {
  id:               string;
  buzzboardOrderId: string;
  orderId:          string;
  tier:             string;
  status:           'draft' | 'locked' | 'submitted';
  wordCount:        number;
  pageCount:        number;
  pages:            PageContent[];
  businessBrief:    BusinessBrief;
  pageInput:        PageInput;
  sitemapSections:  SitemapSection[];
  reviewReport?:    ReviewReport | null;
}

export interface ReviewReport {
  completedAt: string;
  issues:      ReviewIssue[];
}

export interface ReviewIssue {
  pageId:           string;
  pageName:         string;
  sectionName:      string;
  issueText:        string;
  issueType:        'structural' | 'grammar' | 'mapping' | 'content';
  fixedContent?:    string;
  reasoning:        string;
  resolution:       'pending' | 'resolved' | 'rejected';
  rejectionReason?: string;
}

export type EditScope =
  | { type: 'field';       fieldId: string; pageId: string }
  | { type: 'selection';   fieldId: string; pageId: string; selectedText: string; startOffset: number; endOffset: number }
  | { type: 'page';        pageId: string }
  | { type: 'multi_field'; fieldIds: string[]; pageId: string }
  | { type: 'document' };

export interface CanvasEdit {
  fieldId:  string;
  pageId:   string;
  newValue: string;
  partial?: {
    originalFragment: string;
    newFragment:      string;
    startOffset:      number;
    endOffset:        number;
  };
}

export type TurnRole = 'user' | 'assistant';

export interface ConversationTurn {
  id:        string;
  role:      TurnRole;
  text:      string;
  timestamp: string;
  editScope?:     EditScope;
  editsApplied?:  CanvasEdit[];
  options?:       string[];
  undoSnapshot?:  Record<string, string>;
}
