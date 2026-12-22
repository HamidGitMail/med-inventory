export type FieldRef = {
  field: string;
  meaning: string;
  required: boolean;
  rules: string;
  example: string;
};

export type StatusInfo = {
  status: string;
  meaning: string;
  transitions: string;
};

export type ErrorInfo = {
  error: string;
  meaning: string;
  fix: string;
};

export type RelatedScreen = {
  href: string;
  label: string;
  why: string;
};

export type ScreenHelp = {
  slug: string;
  title: string;
  purpose: string;
  permissions: string;
  fields: FieldRef[];
  howItWorks: string[];
  businessRules: string;
  workflow: string;
  statuses?: StatusInfo[];
  commonErrors?: ErrorInfo[];
  relatedScreens: RelatedScreen[];
};

export type GlossaryEntry = {
  term: string;
  definition: string;
};
