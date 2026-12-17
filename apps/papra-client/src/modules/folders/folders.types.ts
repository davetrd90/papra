export type Folder = {
  id: string;
  organizationId: string;
  name: string;
  parentId: string | null;
  createdBy?: string | null;
  createdAt: Date;
  updatedAt: Date;
  documentCount: number;
};

export type FolderLocation = string;
