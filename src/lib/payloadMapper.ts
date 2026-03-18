import type { CanvasOrder } from '../types/canvas';
import { serializeToPlainText } from '../../payload/lib/lexicalSerializers';

// ─── Converts Payload's CanvasOrder document → our frontend CanvasOrder type ──
// Payload returns exactly what we defined in the collection.
// This is a simple shape adapter, not a translation layer.

export function payloadToCanvasOrder(doc: any): CanvasOrder {
  return {
    id:              doc.id,
    orderId:         doc.orderId,
    buzzboardOrderId:doc.buzzboardOrderId,
    tier:            doc.tier ?? 'Standard',
    status:          doc.status ?? 'draft',
    wordCount:       doc.wordCount ?? 0,
    pageCount:       doc.pages?.length ?? 0,
    businessBrief: {
      businessName: doc.businessBrief?.businessName ?? '',
      industry:     doc.businessBrief?.industry ?? '',
      briefSummary: doc.businessBrief?.briefSummary ?? '',
      sitemap:      (doc.businessBrief?.sitemap ?? []).map((s: any) => s.pageTitle),
    },
    pageInput: {
      activePage:        doc.pageInputs?.[0]?.pageTitle ?? '',
      primaryKeywords:   doc.pageInputs?.[0]?.primaryKeywords ?? '',
      secondaryKeywords: doc.pageInputs?.[0]?.secondaryKeywords ?? '',
      copywritingType:   doc.pageInputs?.[0]?.copywritingType ?? '',
      copywriting:       'Yes',
      pointOfView:       doc.pageInputs?.[0]?.pointOfView ?? '-',
      pageContent:       doc.pageInputs?.[0]?.pageInstructions ?? '-',
      customerAction:    doc.pageInputs?.[0]?.customerAction ?? '',
    },
    sitemapSections: (doc.sitemapSections ?? []).map((s: any) => ({
      pageTitle: s.pageTitle,
      items:     (s.items ?? []).map((i: any) => i.label),
    })),
    pages: (doc.pages ?? []).map((page: any) => ({
      id:          page.pageId,
      pageNumber:  page.pageNumber,
      pageTitle:   page.pageTitle,
      fields: (page.fields ?? []).map((field: any) => ({
        id:         field.fieldId,
        type:       field.type,
        label:      field.label,
        constraint: field.constraint ?? '',
        // For canvas display we use plainValue (the serialised string).
        // The Lexical JSON (field.value) is used only in the rich text editor.
        value:      field.plainValue ?? serializeToPlainText(field.value) ?? '',
        // Attach the raw Lexical JSON for the rich text editor
        lexicalValue: field.value,
      })),
    })),
    // Review report if present
    reviewReport: doc.reviewReport ?? null,
  };
}
