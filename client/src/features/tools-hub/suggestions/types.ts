export type SuggestionTab = 'popular' | 'latest' | 'mine';

export type SuggestionStatus = 'pending' | 'under_review' | 'in_development' | 'launched' | 'rejected';

export type SuggestionCategory = 'games' | 'study_tools' | 'creative' | 'general';

export type ToolSuggestion = {
  id: string;
  title: string;
  body: string;
  category: SuggestionCategory;
  status: SuggestionStatus;
  upvotes: number;
  voted: boolean;
  commentCount: number;
  createdAt: string;
  mine?: boolean;
};

export type SuggestionComment = {
  id: string;
  body: string;
  authorLabel: string;
  createdAt: string;
  hidden?: boolean;
};

export type SuggestionsResponse = {
  items: ToolSuggestion[];
  hasMore: boolean;
};

export type ModerationSuggestion = ToolSuggestion & {
  moderated: boolean;
  authorId?: string;
  pendingComments?: number;
};
