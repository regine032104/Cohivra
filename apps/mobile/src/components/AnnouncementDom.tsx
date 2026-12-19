'use dom';

import '@cohivra/editor/editor.css';
import '@cohivra/editor/announcements.css';
import './feed.css';
import { AnnouncementBoard, type BoardProps } from '@cohivra/editor/announcements';
import type { AccentName, Scheme } from '@cohivra/shared';
import type { DOMProps } from 'expo/dom';
import { useDomTheme } from './domTheme';

export default function AnnouncementDom(props: BoardProps & { scheme: Scheme; accent: AccentName; dom?: DOMProps }) {
  useDomTheme(props.scheme, props.accent);
  return <div style={{width:"100vw", padding: "12px 16px"}}><AnnouncementBoard {...props} messageEditor /></div>;
}
