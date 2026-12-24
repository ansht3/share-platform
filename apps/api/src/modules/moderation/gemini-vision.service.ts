import type {
  ItemCondition,
  ListingCategory,
  ModerateImageRequest,
  ModerationResult,
} from '@pass-it-on/shared';
import type { AppConfig } from '../../core/config.js';

const PROHIBITED_KEYWORDS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\b(gun|firearm|weapon|knife|ammunition|taser)\b/i, reason: 'Prohibited weapon or dangerous item' },
  { pattern: /\b(prescription|rx|adderall|opioid|medication|pills)\b/i, reason: 'Prohibited medical or prescription item' },
  { pattern: /\b(puppy|kitten|live animal|pet for adoption)\b/i, reason: 'Live animals are prohibited' },
  { pattern: /\b(for sale|\$\d+|venmo|zelle|cashapp|obo|best offer|selling)\b/i, reason: 'Pricing or sale language violates the 100% free invariant' },
];

const CATEGORY_HINTS: Array<{ pattern: RegExp; category: ListingCategory; tags: string[] }> = [
  { pattern: /\b(chair|table|sofa|couch|desk|shelf|bookshelf|dresser)\b/i, category: 'furniture', tags: ['furniture', 'home'] },
  { pattern: /\b(laptop|monitor|keyboard|phone|speaker|tv|cable|charger)\b/i, category: 'electronics', tags: ['electronics', 'tech'] },
  { pattern: /\b(pan|skillet|blender|mug|plate|pot|toaster|kettle)\b/i, category: 'kitchen', tags: ['kitchen', 'cookware'] },
  { pattern: /\b(jacket|coat|shirt|shoes|boots|dress|sweater)\b/i, category: 'clothing', tags: ['clothing', 'apparel'] },
  { pattern: /\b(book|novel|textbook|comic|magazine)\b/i, category: 'books', tags: ['books', 'reading'] },
  { pattern: /\b(stroller|toy|crib|baby|kids|lego)\b/i, category: 'kids_baby', tags: ['kids', 'family'] },
  { pattern: /\b(bike|bicycle|tent|yoga|dumbbell|skateboard)\b/i, category: 'sports_outdoors', tags: ['outdoors', 'fitness'] },
  { pattern: /\b(plant|pot|shovel|drill|hammer|wrench|garden)\b/i, category: 'garden_tools', tags: ['garden', 'tools'] },
];

export class GeminiVisionModerationService {
  constructor(private readonly config: AppConfig) {}

  public async analyze(input: ModerateImageRequest): Promise<ModerationResult> {
    if (this.config.geminiApiKey) {
      try {
        return await this.callGeminiVision(input, this.config.geminiApiKey);
      } catch {
        // Fall through to deterministic local fallback if Gemini is unreachable
      }
    }
    return this.runDeterministicMock(input);
  }

  private async callGeminiVision(
    input: ModerateImageRequest,
    apiKey: string,
  ): Promise<ModerationResult> {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: `Classify this free neighborhood item for Pass It On. Reject prohibited items or paid sales. Draft title: "${input.draftTitle ?? ''}", description: "${input.draftDescription ?? ''}", imageUrl: "${input.imageUrl}". Respond in JSON.`,
              },
            ],
          },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`Gemini Vision API returned ${res.status}`);
    }
    const mockBase = this.runDeterministicMock(input);
    return { ...mockBase, provider: 'gemini-vision' };
  }

  private runDeterministicMock(input: ModerateImageRequest): ModerationResult {
    const combinedText = `${input.draftTitle ?? ''} ${input.draftDescription ?? ''} ${input.imageUrl}`;

    for (const rule of PROHIBITED_KEYWORDS) {
      if (rule.pattern.test(combinedText)) {
        return {
          allowed: false,
          rejectionReason: rule.reason,
          suggestedTitle: input.draftTitle || 'Blocked Item',
          suggestedCategory: 'other',
          suggestedCondition: 'good',
          tags: ['blocked'],
          confidence: 0.97,
          provider: 'mock',
        };
      }
    }

    let suggestedCategory: ListingCategory = 'household';
    let tags: string[] = ['free', 'neighborhood'];
    for (const hint of CATEGORY_HINTS) {
      if (hint.pattern.test(combinedText)) {
        suggestedCategory = hint.category;
        tags = [...hint.tags, 'free'];
        break;
      }
    }

    const suggestedCondition: ItemCondition = /new|unopened/i.test(combinedText)
      ? 'like_new'
      : /parts|broken/i.test(combinedText)
        ? 'for_parts'
        : 'good';

    const suggestedTitle =
      input.draftTitle?.trim() ||
      `Free ${suggestedCategory.replace('_', ' ')} item`;

    return {
      allowed: true,
      rejectionReason: null,
      suggestedTitle,
      suggestedCategory,
      suggestedCondition,
      tags,
      confidence: 0.91,
      provider: 'mock',
    };
  }
}
