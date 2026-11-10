import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import { Markdown } from 'tiptap-markdown';

// Expose globally on window for self-hosted vanilla usage
window.Tiptap = {
  Editor,
  StarterKit,
  Table,
  TableRow,
  TableCell,
  TableHeader,
  Image,
  Link,
  Placeholder,
  Markdown,
};

export {
  Editor,
  StarterKit,
  Table,
  TableRow,
  TableCell,
  TableHeader,
  Image,
  Link,
  Placeholder,
  Markdown,
};
