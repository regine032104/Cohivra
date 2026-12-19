import {
  Archive, Bell, CalendarDays, CalendarRange, ChartNoAxesColumn, ChartNoAxesGantt,
  Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, CircleAlert, CircleCheck,
  Clock, Columns3, Copy, Download, Ellipsis, FileText, Folder, GripVertical,
  History, House, LayoutDashboard, LayoutGrid, Link2, List, LogOut, Mail, Paperclip,
  MessagesSquare, Save, Send, Megaphone, Pause, Play, Plus, Printer, Search, Share2, SlidersHorizontal, SquareCheck,
  Ticket, Trash2, Upload, UserRound, UsersRound, X,
} from "lucide-react";

const icons = {
  announcement: Megaphone, chat: MessagesSquare, save: Save, send: Send,
  timeline: ChartNoAxesGantt, dashboard: LayoutDashboard, home: House, projects: Columns3,
  meetings: CalendarRange, documents: FileText, folder: Folder, chart: ChartNoAxesColumn,
  grid: LayoutGrid, list: List, team: UsersRound, forward: ChevronRight, back: ChevronLeft,
  plus: Plus, grip: GripVertical, close: X, search: Search, alert: CircleAlert, done: CircleCheck,
  play: Play, settings: SlidersHorizontal, tasks: SquareCheck, download: Download, upload: Upload,
  copy: Copy, trash: Trash2, share: Share2, print: Printer, link: Link2, tickets: Ticket,
  history: History, calendar: CalendarDays, mail: Mail, pause: Pause, paperclip: Paperclip,
  archive: Archive, bell: Bell, user: UserRound, check: Check, more: Ellipsis, clock: Clock,
  up: ChevronUp, down: ChevronDown, signOut: LogOut,
};

export type IconName = keyof typeof icons;

export function Icon({ name, className = "size-5" }: { name: IconName; className?: string }) {
  const Glyph = icons[name];
  return <Glyph aria-hidden="true" strokeWidth={1.75} className={`shrink-0 ${className}`} />;
}
