import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  Award,
  Check,
  Eye,
  EyeOff,
  Megaphone,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ADMIN_ACCOUNT_LABEL } from '../lib/admin';
import { useI18n } from '../lib/i18n';
import {
  approveOpenVerSubmissionAdmin,
  createGlobalAnnouncementAdmin,
  deleteLevelAdmin,
  deleteLevelSubmissionAdmin,
  deleteNotificationAdmin,
  deleteOpenVerificationAdmin,
  deleteRecordAdmin,
  fetchAllLevelsAdmin,
  fetchAllLevelSubmissionsAdmin,
  fetchAllNotificationsAdmin,
  fetchAllRecordsAdmin,
  fetchLeaderboardEntries,
  fetchOpenVerifications,
  getLeaderboardEntryAdmin,
  moveLevelToOpenVerAdmin,
  rejectLevelSubmissionAdmin,
  reviewRecordAdmin,
  saveLevelAdmin,
  saveOpenVerificationAdmin,
  setLeaderboardVisibilityAdmin,
  updatePlayerTitleAdmin,
} from '../lib/firestoreApi';
import {
  DEFAULT_TITLE_COLOR,
  TITLE_MAX,
  sanitizeTitleColor,
  validatePlayerTitle,
  validateTitleColor,
} from '../lib/validation';
import { PlayerTitleBadge } from './PlayerTitleBadge';
import type {
  AppNotification,
  CompletionRecord,
  LeaderboardEntry,
  LevelSubmission,
  ListLevel,
  OpenVerification,
  RecordStatus,
} from '../types/models';

interface AdminPanelProps {
  adminUid: string;
  onDataChanged: () => void;
}

type AdminSection =
  | 'records'
  | 'submissions'
  | 'levels'
  | 'open_ver'
  | 'titles'
  | 'announcements';
type RecordFilter = 'pending' | 'approved' | 'rejected' | 'all';

const TITLE_COLOR_SWATCHES = [
  '#f5f5f5',
  '#a3a3a3',
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#38bdf8',
  '#6366f1',
  '#a855f7',
  '#ec4899',
];

const STATUS_LABEL_RU: Record<RecordStatus, string> = {
  pending: 'На проверке',
  approved: 'Принято',
  rejected: 'Отклонено',
};

const STATUS_LABEL_EN: Record<RecordStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
};

const TIER_LABEL: Record<'main' | 'extended' | 'legacy', string> = {
  main: 'Main List',
  extended: 'Main List',
  legacy: 'Main List',
};

interface LevelFormState {
  category: 'main' | 'open_ver';
  position: string;
  name: string;
  creator: string;
  verifier: string;
  gdLevelId: string;
  showcaseUrl: string;
  videoUrl: string;
  tier: 'main' | 'extended' | 'legacy';
  points: string;
  lengthSeconds: string;
  hasEndArt: boolean;
  endArtSafe: boolean;
  isPublished: boolean;
}

function emptyLevelForm(nextPosition: number): LevelFormState {
  return {
    category: 'main',
    position: String(nextPosition),
    name: '',
    creator: '',
    verifier: '',
    gdLevelId: '',
    showcaseUrl: '',
    videoUrl: '',
    tier: 'main',
    points: '100',
    lengthSeconds: '8',
    hasEndArt: false,
    endArtSafe: true,
    isPublished: true,
  };
}

export function AdminPanel({ adminUid, onDataChanged }: AdminPanelProps) {
  const { isRu } = useI18n();
  const statusLabel = isRu ? STATUS_LABEL_RU : STATUS_LABEL_EN;
  const [section, setSection] = useState<AdminSection>('records');
  const [levels, setLevels] = useState<ListLevel[]>([]);
  const [records, setRecords] = useState<CompletionRecord[]>([]);
  const [submissions, setSubmissions] = useState<LevelSubmission[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [recordFilter, setRecordFilter] = useState<RecordFilter>('pending');
  const [subFilter, setSubFilter] = useState<RecordFilter>('pending');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [subCodeDrafts, setSubCodeDrafts] = useState<Record<string, string>>({});
  const [subNoteDrafts, setSubNoteDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const [editingLevelId, setEditingLevelId] = useState<string | null>(null);
  const [approvingSubmissionId, setApprovingSubmissionId] = useState<string | null>(null);
  const [approvingSubmitterUid, setApprovingSubmitterUid] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<LevelFormState>(emptyLevelForm(1));
  const [formError, setFormError] = useState<string | null>(null);
  const [savingLevel, setSavingLevel] = useState(false);

  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [postingAnn, setPostingAnn] = useState(false);

  const [openVerifications, setOpenVerifications] = useState<OpenVerification[]>([]);
  const [openVerFormOpen, setOpenVerFormOpen] = useState(false);
  const [editingOpenVerId, setEditingOpenVerId] = useState<string | null>(null);
  const [openVerName, setOpenVerName] = useState('');
  const [openVerGdId, setOpenVerGdId] = useState('');
  const [openVerCreator, setOpenVerCreator] = useState('');
  const [openVerError, setOpenVerError] = useState<string | null>(null);
  const [savingOpenVer, setSavingOpenVer] = useState(false);

  const [players, setPlayers] = useState<LeaderboardEntry[]>([]);
  const [myLeaderboardEntry, setMyLeaderboardEntry] = useState<LeaderboardEntry | null>(
    null
  );
  const [togglingVisibility, setTogglingVisibility] = useState(false);
  const [playerSearch, setPlayerSearch] = useState('');
  const [selectedPlayerUid, setSelectedPlayerUid] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState('');
  const [titleColorDraft, setTitleColorDraft] = useState(DEFAULT_TITLE_COLOR);
  const [savingTitle, setSavingTitle] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [lvls, recs, subs, notifs, lb, myLb, openVers] = await Promise.all([
        fetchAllLevelsAdmin(),
        fetchAllRecordsAdmin(),
        fetchAllLevelSubmissionsAdmin(),
        fetchAllNotificationsAdmin(),
        fetchLeaderboardEntries(),
        getLeaderboardEntryAdmin(adminUid).catch(() => null),
        fetchOpenVerifications(),
      ]);
      setLevels(lvls);
      setRecords(recs);
      setSubmissions(subs);
      setNotifications(notifs);
      setOpenVerifications(openVers);
      setMyLeaderboardEntry(myLb);
      if (myLb && !lb.some((p) => p.uid === myLb.uid)) {
        setPlayers([myLb, ...lb]);
      } else {
        setPlayers(lb);
      }
    } catch {
      setError(
        isRu
          ? 'Не удалось загрузить данные админ-панели.'
          : 'Failed to load admin panel data.'
      );
    } finally {
      setLoading(false);
    }
  }, [isRu, adminUid]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const pendingRecordsCount = useMemo(
    () => records.filter((r) => r.status === 'pending').length,
    [records]
  );

  const pendingSubsCount = useMemo(
    () => submissions.filter((s) => s.status === 'pending').length,
    [submissions]
  );

  const filteredRecords = useMemo(() => {
    if (recordFilter === 'all') return records;
    return records.filter((r) => r.status === recordFilter);
  }, [records, recordFilter]);

  const filteredSubmissions = useMemo(() => {
    if (subFilter === 'all') return submissions;
    return submissions.filter((s) => s.status === subFilter);
  }, [submissions, subFilter]);

  const filteredPlayers = useMemo(() => {
    const q = playerSearch.trim().toLowerCase().replace(/^@+/, '');
    if (!q) return players;
    return players.filter(
      (p) =>
        p.discordHandle.toLowerCase().replace(/^@+/, '').includes(q) ||
        p.displayName.toLowerCase().includes(q) ||
        p.gdUsername.toLowerCase().includes(q)
    );
  }, [players, playerSearch]);

  const selectedPlayer = useMemo(
    () => players.find((p) => p.uid === selectedPlayerUid) ?? null,
    [players, selectedPlayerUid]
  );

  function selectPlayerForTitle(player: LeaderboardEntry) {
    setSelectedPlayerUid(player.uid);
    setTitleDraft(player.title ?? '');
    setTitleColorDraft(sanitizeTitleColor(player.titleColor) || DEFAULT_TITLE_COLOR);
    setError(null);
    setFeedback(null);
  }

  function openNewLevelForm() {
    setEditingLevelId(null);
    setApprovingSubmissionId(null);
    setApprovingSubmitterUid(null);
    setForm(emptyLevelForm(levels.length + 1));
    setFormError(null);
    setFormOpen(true);
  }

  function openEditLevelForm(level: ListLevel) {
    setEditingLevelId(level.id);
    setApprovingSubmissionId(null);
    setApprovingSubmitterUid(null);
    setForm({
      category: 'main',
      position: String(level.position),
      name: level.name,
      creator: level.creator,
      verifier: level.verifier,
      gdLevelId: level.gdLevelId,
      showcaseUrl: level.showcaseUrl || '',
      videoUrl: level.videoUrl || '',
      tier: 'main',
      points: String(level.points),
      lengthSeconds: String(level.lengthSeconds ?? 8),
      hasEndArt: Boolean(level.hasEndArt),
      endArtSafe: level.endArtSafe !== false,
      isPublished: level.isPublished,
    });
    setFormError(null);
    setFormOpen(true);
  }

  function openApproveSubmissionForm(sub: LevelSubmission) {
    setEditingLevelId(null);
    setApprovingSubmissionId(sub.id);
    setApprovingSubmitterUid(sub.uid);
    setForm({
      category: 'main',
      position: String(sub.suggestedPosition),
      name: sub.name,
      creator: sub.creator,
      verifier: sub.verifier,
      gdLevelId: sub.gdLevelId,
      showcaseUrl: sub.showcaseUrl,
      videoUrl: sub.verificationUrl,
      tier: 'main',
      points: '100',
      lengthSeconds: String(sub.lengthSeconds),
      hasEndArt: sub.hasEndArt,
      endArtSafe: sub.endArtSafe,
      isPublished: true,
    });
    setFormError(null);
    setSection('levels');
    setFormOpen(true);
  }

  async function handleSaveLevel(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setFeedback(null);

    if (form.category === 'open_ver' && !approvingSubmissionId) {
      setSavingLevel(true);
      try {
        if (editingLevelId) {
          await moveLevelToOpenVerAdmin(
            editingLevelId,
            {
              name: form.name,
              gdLevelId: form.gdLevelId,
              creator: form.creator,
            },
            adminUid
          );
        } else {
          await saveOpenVerificationAdmin(
            {
              name: form.name,
              gdLevelId: form.gdLevelId,
              creator: form.creator,
            },
            adminUid
          );
        }
        setFormOpen(false);
        setEditingLevelId(null);
        setApprovingSubmissionId(null);
        setApprovingSubmitterUid(null);
        setFeedback(
          editingLevelId
            ? isRu
              ? 'Челлендж перенесён в Open Ver.'
              : 'Challenge moved to Open Ver.'
            : isRu
              ? 'Уровень добавлен в Open Ver.'
              : 'Level added to Open Ver.'
        );
        await loadAll();
        onDataChanged();
      } catch (err) {
        setFormError(
          err instanceof Error
            ? err.message
            : isRu
              ? 'Не удалось перенести уровень в Open Ver.'
              : 'Failed to save level to Open Ver.'
        );
      } finally {
        setSavingLevel(false);
      }
      return;
    }

    const parsedLength = Number(form.lengthSeconds.replace(',', '.'));
    const parsedPosition = Number(form.position);
    const parsedPoints = Number(form.points.replace(',', '.'));

    if (!Number.isFinite(parsedLength) || parsedLength <= 0) {
      setFormError(
        isRu
          ? 'Укажите корректную длину челленджа в секундах.'
          : 'Enter a valid challenge length in seconds.'
      );
      return;
    }
    if (parsedLength > 8 && !form.hasEndArt) {
      setFormError(
        isRu
          ? 'Правило 2: челлендж длиннее 8 сек разрешён только если после 8-й секунды идёт end art.'
          : 'Rule 2: challenges longer than 8 sec are only allowed with end art after the 8th second.'
      );
      return;
    }
    if (form.hasEndArt && !form.endArtSafe) {
      setFormError(
        isRu
          ? 'Правило 3: в end art запрещается любое убийство игрока.'
          : 'Rule 3: killing the player in end art is strictly forbidden.'
      );
      return;
    }

    setSavingLevel(true);
    try {
      await saveLevelAdmin(
        {
          position: parsedPosition,
          name: form.name,
          creator: form.creator,
          verifier: form.verifier,
          gdLevelId: form.gdLevelId,
          showcaseUrl: form.showcaseUrl,
          videoUrl: form.videoUrl,
          tier: form.tier,
          points: parsedPoints,
          lengthSeconds: parsedLength,
          hasEndArt: form.hasEndArt,
          endArtSafe: form.hasEndArt ? form.endArtSafe : true,
          isPublished: form.isPublished,
        },
        editingLevelId ?? undefined,
        approvingSubmissionId
          ? {
              id: approvingSubmissionId,
              adminUid,
              submitterUid: approvingSubmitterUid ?? undefined,
            }
          : undefined,
        adminUid
      );
      setFormOpen(false);
      setEditingLevelId(null);
      setApprovingSubmissionId(null);
      setApprovingSubmitterUid(null);
      setFeedback(
        approvingSubmissionId
          ? isRu
            ? 'Заявка принята, челлендж поставлен в лист и уведомления отправлены.'
            : 'Submission approved, challenge placed on the list, and notifications sent.'
          : editingLevelId
            ? isRu
              ? 'Челлендж обновлён.'
              : 'Challenge updated.'
            : isRu
              ? 'Челлендж добавлен в лист и опубликован анонс.'
              : 'Challenge added to the list and announcement published.'
      );
      await loadAll();
      onDataChanged();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : isRu
            ? 'Не удалось сохранить челлендж.'
            : 'Failed to save challenge.'
      );
    } finally {
      setSavingLevel(false);
    }
  }

  async function handleDeleteLevel(level: ListLevel) {
    setBusyId(level.id);
    setFeedback(null);
    try {
      await deleteLevelAdmin(level.id, {
        name: level.name,
        gdLevelId: level.gdLevelId,
        isPublished: level.isPublished,
        adminUid,
      });
      setFeedback(
        isRu
          ? `Челлендж «${level.name}» удалён из листа.`
          : `Challenge “${level.name}” removed from the list.`
      );
      await loadAll();
      onDataChanged();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isRu
            ? 'Не удалось удалить челлендж.'
            : 'Failed to delete challenge.'
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleReview(
    record: CompletionRecord,
    decision: 'approved' | 'rejected'
  ) {
    setBusyId(record.id);
    setFeedback(null);
    setError(null);
    try {
      await reviewRecordAdmin({
        record,
        decision,
        reviewerNote: noteDrafts[record.id] ?? record.reviewerNote ?? '',
        adminUid,
      });
      setFeedback(
        decision === 'approved'
          ? isRu
            ? `Прохождение ${record.discordHandle} принято (+${record.levelPoints.toFixed(2)} pts).`
            : `${record.discordHandle}'s completion approved (+${record.levelPoints.toFixed(2)} pts).`
          : isRu
            ? `Прохождение ${record.discordHandle} отклонено.`
            : `${record.discordHandle}'s completion rejected.`
      );
      await loadAll();
      onDataChanged();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isRu
            ? 'Ошибка при обработке заявки.'
            : 'Failed to review record.'
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteRecord(recordId: string) {
    setBusyId(recordId);
    setFeedback(null);
    try {
      await deleteRecordAdmin(recordId);
      setFeedback(isRu ? 'Заявка удалена.' : 'Record deleted.');
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isRu
            ? 'Не удалось удалить заявку.'
            : 'Failed to delete record.'
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleRejectSubmission(sub: LevelSubmission) {
    setBusyId(sub.id);
    setFeedback(null);
    setError(null);
    const code = (subCodeDrafts[sub.id] ?? '').trim();
    const reason = (subNoteDrafts[sub.id] ?? sub.reviewerNote ?? '').trim();
    const combinedNote = (code && reason
      ? `${code} — ${reason}`
      : code || reason
    ).slice(0, 300);
    try {
      await rejectLevelSubmissionAdmin(
        sub.id,
        combinedNote,
        adminUid,
        { uid: sub.uid, name: sub.name }
      );
      setFeedback(
        combinedNote
          ? isRu
            ? `Заявка на уровень «${sub.name}» отклонена (${combinedNote}), автор уведомлён.`
            : `Level submission “${sub.name}” rejected (${combinedNote}) and author notified.`
          : isRu
            ? `Заявка на уровень «${sub.name}» отклонена, автор уведомлён.`
            : `Level submission “${sub.name}” rejected and author notified.`
      );
      await loadAll();
      onDataChanged();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isRu
            ? 'Не удалось отклонить заявку.'
            : 'Failed to reject submission.'
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleApproveOpenVerSubmission(sub: LevelSubmission) {
    setBusyId(sub.id);
    setFeedback(null);
    setError(null);
    try {
      await approveOpenVerSubmissionAdmin(
        sub,
        subNoteDrafts[sub.id] ?? sub.reviewerNote ?? '',
        adminUid
      );
      setFeedback(
        isRu
          ? `Уровень «${sub.name}» добавлен в Open Ver, автор уведомлён.`
          : `Level “${sub.name}” added to Open Ver and author notified.`
      );
      await loadAll();
      onDataChanged();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isRu
            ? 'Не удалось добавить заявку в Open Ver.'
            : 'Failed to approve Open Ver submission.'
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteSubmission(sub: LevelSubmission) {
    setBusyId(sub.id);
    setFeedback(null);
    try {
      await deleteLevelSubmissionAdmin(sub.id, {
        uid: sub.uid,
        name: sub.name,
        adminUid,
      });
      setFeedback(
        isRu
          ? 'Заявка на уровень удалена, автор уведомлён.'
          : 'Level submission deleted and author notified.'
      );
      await loadAll();
      onDataChanged();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isRu
            ? 'Не удалось удалить заявку.'
            : 'Failed to delete submission.'
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateAnnouncement(event: FormEvent) {
    event.preventDefault();
    setFeedback(null);
    setError(null);
    setPostingAnn(true);
    try {
      await createGlobalAnnouncementAdmin(adminUid, annTitle, annBody);
      setAnnTitle('');
      setAnnBody('');
      setFeedback(
        isRu
          ? 'Анонс опубликован для всех игроков.'
          : 'Announcement published for all players.'
      );
      await loadAll();
      onDataChanged();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isRu
            ? 'Не удалось опубликовать анонс.'
            : 'Failed to publish announcement.'
      );
    } finally {
      setPostingAnn(false);
    }
  }

  async function handleDeleteNotification(id: string) {
    setBusyId(id);
    setFeedback(null);
    try {
      await deleteNotificationAdmin(id);
      setFeedback(isRu ? 'Анонс удалён.' : 'Announcement deleted.');
      await loadAll();
      onDataChanged();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isRu
            ? 'Не удалось удалить анонс.'
            : 'Failed to delete announcement.'
      );
    } finally {
      setBusyId(null);
    }
  }

  function openNewOpenVerForm() {
    setEditingOpenVerId(null);
    setOpenVerName('');
    setOpenVerGdId('');
    setOpenVerCreator('');
    setOpenVerError(null);
    setOpenVerFormOpen(true);
  }

  function openEditOpenVerForm(item: OpenVerification) {
    setEditingOpenVerId(item.id);
    setOpenVerName(item.name);
    setOpenVerGdId(item.gdLevelId);
    setOpenVerCreator(item.creator);
    setOpenVerError(null);
    setOpenVerFormOpen(true);
  }

  async function handleSaveOpenVer(event: FormEvent) {
    event.preventDefault();
    setOpenVerError(null);
    setFeedback(null);
    setSavingOpenVer(true);
    try {
      await saveOpenVerificationAdmin(
        {
          name: openVerName,
          gdLevelId: openVerGdId,
          creator: openVerCreator,
        },
        adminUid,
        editingOpenVerId ?? undefined
      );
      setOpenVerFormOpen(false);
      setEditingOpenVerId(null);
      setOpenVerName('');
      setOpenVerGdId('');
      setOpenVerCreator('');
      setFeedback(
        editingOpenVerId
          ? isRu
            ? 'Уровень Open ver обновлён.'
            : 'Open ver level updated.'
          : isRu
            ? 'Уровень добавлен в Open ver.'
            : 'Level added to Open ver.'
      );
      await loadAll();
      onDataChanged();
    } catch (err) {
      setOpenVerError(
        err instanceof Error
          ? err.message
          : isRu
            ? 'Не удалось сохранить уровень Open ver.'
            : 'Failed to save Open ver level.'
      );
    } finally {
      setSavingOpenVer(false);
    }
  }

  async function handleDeleteOpenVer(item: OpenVerification) {
    setBusyId(item.id);
    setFeedback(null);
    setError(null);
    try {
      await deleteOpenVerificationAdmin(item.id);
      setFeedback(
        isRu
          ? `Уровень «${item.name}» удалён из Open ver.`
          : `Level “${item.name}” removed from Open ver.`
      );
      await loadAll();
      onDataChanged();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isRu
            ? 'Не удалось удалить уровень Open ver.'
            : 'Failed to delete Open ver level.'
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleSavePlayerTitle(event: FormEvent) {
    event.preventDefault();
    if (!selectedPlayer) return;
    setFeedback(null);
    setError(null);

    const titleCheck = validatePlayerTitle(titleDraft);
    if (!titleCheck.valid) {
      setError(titleCheck.error || (isRu ? 'Некорректный титул.' : 'Invalid title.'));
      return;
    }
    const colorCheck = validateTitleColor(titleColorDraft);
    if (!colorCheck.valid) {
      setError(colorCheck.error || (isRu ? 'Некорректный цвет.' : 'Invalid color.'));
      return;
    }

    setSavingTitle(true);
    try {
      const saved = await updatePlayerTitleAdmin({
        uid: selectedPlayer.uid,
        title: titleCheck.normalized,
        titleColor: colorCheck.normalized,
      });
      setPlayers((prev) =>
        prev.map((p) =>
          p.uid === selectedPlayer.uid
            ? { ...p, title: saved.title, titleColor: saved.titleColor }
            : p
        )
      );
      setTitleDraft(saved.title);
      setTitleColorDraft(saved.titleColor || DEFAULT_TITLE_COLOR);
      setFeedback(
        saved.title
          ? isRu
            ? `Титул «${saved.title}» назначен игроку ${selectedPlayer.discordHandle}.`
            : `Title “${saved.title}” assigned to ${selectedPlayer.discordHandle}.`
          : isRu
            ? `Титул игрока ${selectedPlayer.discordHandle} сброшен.`
            : `Title cleared for ${selectedPlayer.discordHandle}.`
      );
      onDataChanged();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isRu
            ? 'Не удалось сохранить титул.'
            : 'Failed to save title.'
      );
    } finally {
      setSavingTitle(false);
    }
  }

  async function handleClearPlayerTitle() {
    if (!selectedPlayer) return;
    setFeedback(null);
    setError(null);
    setSavingTitle(true);
    try {
      await updatePlayerTitleAdmin({
        uid: selectedPlayer.uid,
        title: '',
        titleColor: '',
      });
      setPlayers((prev) =>
        prev.map((p) =>
          p.uid === selectedPlayer.uid ? { ...p, title: '', titleColor: '' } : p
        )
      );
      setTitleDraft('');
      setTitleColorDraft(DEFAULT_TITLE_COLOR);
      setFeedback(
        isRu
          ? `Титул игрока ${selectedPlayer.discordHandle} удалён.`
          : `Title removed from ${selectedPlayer.discordHandle}.`
      );
      onDataChanged();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isRu
            ? 'Не удалось удалить титул.'
            : 'Failed to remove title.'
      );
    } finally {
      setSavingTitle(false);
    }
  }

  async function handleToggleCloseLeaderboard() {
    if (!myLeaderboardEntry) return;
    const nextIsPublic = !myLeaderboardEntry.isPublic;
    setTogglingVisibility(true);
    setError(null);
    setFeedback(null);
    try {
      await setLeaderboardVisibilityAdmin(adminUid, nextIsPublic);
      const updatedEntry: LeaderboardEntry = {
        ...myLeaderboardEntry,
        isPublic: nextIsPublic,
      };
      setMyLeaderboardEntry(updatedEntry);
      setPlayers((prev) =>
        prev.some((p) => p.uid === adminUid)
          ? prev.map((p) => (p.uid === adminUid ? updatedEntry : p))
          : [updatedEntry, ...prev]
      );
      setFeedback(
        nextIsPublic
          ? isRu
            ? 'Вы снова отображаетесь в лидерборде.'
            : 'You are now visible on the leaderboard again.'
          : isRu
            ? 'Close leaderboard включён: вы скрыты из лидерборда.'
            : 'Close leaderboard enabled: you are now hidden from the leaderboard.'
      );
      onDataChanged();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isRu
            ? 'Не удалось изменить видимость в лидерборде.'
            : 'Failed to toggle leaderboard visibility.'
      );
    } finally {
      setTogglingVisibility(false);
    }
  }

  const isHiddenFromLeaderboard = Boolean(
    myLeaderboardEntry && !myLeaderboardEntry.isPublic
  );

  const parsedLenPreview = Number(form.lengthSeconds.replace(',', '.'));
  const needsEndArt = Number.isFinite(parsedLenPreview) && parsedLenPreview > 8;

  return (
    <section
      className="space-y-8 animate-panel-enter"
      aria-label={isRu ? 'Панель администратора' : 'Admin panel'}
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/12 pb-6">
        <div className="space-y-2">
          <p className="text-xs font-mono text-neutral-400">
            {isRu ? 'Администратор' : 'Administrator'} · {ADMIN_ACCOUNT_LABEL}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#f5f5f5]">
              Admin
            </h1>
            <button
              type="button"
              onClick={handleToggleCloseLeaderboard}
              disabled={togglingVisibility || !myLeaderboardEntry}
              aria-pressed={isHiddenFromLeaderboard}
              title={
                !myLeaderboardEntry
                  ? isRu
                    ? 'Сначала войдите и привяжите профиль'
                    : 'Link your profile first'
                  : isHiddenFromLeaderboard
                    ? isRu
                      ? 'Нажмите, чтобы снова показаться в лидерборде'
                      : 'Click to show yourself on the leaderboard again'
                    : isRu
                      ? 'Скрыть себя из лидерборда'
                      : 'Hide yourself from the leaderboard'
              }
              className={`h-9 px-3.5 text-xs font-mono font-medium border transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-45 ${
                isHiddenFromLeaderboard
                  ? 'bg-[#f5f5f5] text-[#090909] border-[#f5f5f5] hover:bg-white'
                  : 'bg-[#0e0e0e] text-[#f5f5f5] border-white/25 hover:border-white hover:bg-white/[0.06]'
              }`}
            >
              {isHiddenFromLeaderboard ? (
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {togglingVisibility
                  ? isRu
                    ? 'Обновление...'
                    : 'Updating...'
                  : isHiddenFromLeaderboard
                    ? 'close leaderboard: ON'
                    : 'close leaderboard'}
              </span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3 overflow-x-auto max-w-full">
          <div
            className="inline-flex border border-white/15 bg-[#0e0e0e] p-1 shrink-0"
            role="tablist"
            aria-label={isRu ? 'Разделы админки' : 'Admin sections'}
          >
            <button
              type="button"
              role="tab"
              aria-selected={section === 'records'}
              onClick={() => setSection('records')}
              className={`px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                section === 'records'
                  ? 'bg-[#f5f5f5] text-[#090909] font-semibold'
                  : 'text-neutral-400 hover:text-[#f5f5f5]'
              }`}
            >
              {isRu ? 'Прохождения' : 'Records'} ({pendingRecordsCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'submissions'}
              onClick={() => setSection('submissions')}
              className={`px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                section === 'submissions'
                  ? 'bg-[#f5f5f5] text-[#090909] font-semibold'
                  : 'text-neutral-400 hover:text-[#f5f5f5]'
              }`}
            >
              {isRu ? 'Заявки уровней' : 'Level submissions'} ({pendingSubsCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'levels'}
              onClick={() => setSection('levels')}
              className={`px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                section === 'levels'
                  ? 'bg-[#f5f5f5] text-[#090909] font-semibold'
                  : 'text-neutral-400 hover:text-[#f5f5f5]'
              }`}
            >
              {isRu ? 'Челленджи' : 'Challenges'} ({levels.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'open_ver'}
              onClick={() => setSection('open_ver')}
              className={`px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                section === 'open_ver'
                  ? 'bg-[#f5f5f5] text-[#090909] font-semibold'
                  : 'text-neutral-400 hover:text-[#f5f5f5]'
              }`}
            >
              Open ver ({openVerifications.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'titles'}
              onClick={() => setSection('titles')}
              className={`px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                section === 'titles'
                  ? 'bg-[#f5f5f5] text-[#090909] font-semibold'
                  : 'text-neutral-400 hover:text-[#f5f5f5]'
              }`}
            >
              {isRu ? 'Титулы' : 'Titles'} ({players.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={section === 'announcements'}
              onClick={() => setSection('announcements')}
              className={`px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                section === 'announcements'
                  ? 'bg-[#f5f5f5] text-[#090909] font-semibold'
                  : 'text-neutral-400 hover:text-[#f5f5f5]'
              }`}
            >
              {isRu ? 'Анонсы' : 'Announcements'} (
              {notifications.filter((n) => n.scope === 'global').length})
            </button>
          </div>

          <button
            type="button"
            onClick={loadAll}
            disabled={loading}
            className="h-10 px-3 border border-white/15 bg-[#0e0e0e] text-[#f5f5f5] hover:border-white disabled:opacity-50 transition-colors cursor-pointer shrink-0"
            aria-label={isRu ? 'Обновить' : 'Refresh'}
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="p-3.5 border border-white/25 bg-white/5 text-xs text-[#f5f5f5] flex items-center justify-between gap-4"
        >
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-neutral-400 hover:text-[#f5f5f5] cursor-pointer"
            aria-label={isRu ? 'Скрыть уведомление' : 'Dismiss notice'}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-3.5 border border-white/40 bg-white/8 text-xs text-[#f5f5f5]"
        >
          {error}
        </div>
      )}

      {/* ---------- Section 1: Completion Records ---------- */}
      {section === 'records' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex border border-white/12 bg-[#0d0d0d] p-1 overflow-x-auto max-w-full">
              {(
                [
                  { id: 'pending', label: isRu ? 'Ожидают' : 'Pending' },
                  { id: 'approved', label: isRu ? 'Принятые' : 'Approved' },
                  { id: 'rejected', label: isRu ? 'Отклонённые' : 'Rejected' },
                  { id: 'all', label: isRu ? 'Все' : 'All' },
                ] as { id: RecordFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRecordFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    recordFilter === tab.id
                      ? 'bg-[#f5f5f5] text-[#090909] font-semibold'
                      : 'text-neutral-400 hover:text-[#f5f5f5]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="text-xs font-mono text-neutral-500 tabular-nums">
              {isRu ? 'Показано' : 'Shown'}: {filteredRecords.length}
            </span>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div key={i} className="h-28 border border-white/10 bg-[#0d0d0d] animate-pulse" />
              ))}
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="border border-white/12 bg-[#0c0c0c] px-6 py-16 text-center space-y-2">
              <h2 className="font-display text-lg font-semibold text-[#f5f5f5]">
                {isRu ? 'Заявок нет' : 'No records'}
              </h2>
              <p className="text-sm text-neutral-400">
                {isRu
                  ? 'Когда игроки отправят прохождения челленджей, они появятся здесь для проверки.'
                  : 'When players submit challenge completions, they will appear here for review.'}
              </p>
            </div>
          ) : (
            <div className="border border-white/12 divide-y divide-white/10 bg-[#0d0d0d]">
              {filteredRecords.map((rec) => {
                const isBusy = busyId === rec.id;
                const draft = noteDrafts[rec.id] ?? rec.reviewerNote;
                return (
                  <article key={rec.id} className="p-5 sm:p-6 space-y-4">
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
                          <span className="text-[#f5f5f5] font-semibold">
                            {rec.playerName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-neutral-300">
                            {rec.discordHandle}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{statusLabel[rec.status]}</span>
                        </div>
                        <h3 className="font-display text-base sm:text-lg font-semibold text-[#f5f5f5]">
                          {rec.levelName}{' '}
                          <span className="font-mono text-xs font-normal text-neutral-400 tabular-nums">
                            +{rec.levelPoints.toFixed(2)} pts
                          </span>
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-300">
                          {typeof rec.enjoyment === 'number' && (
                            <span className="font-mono tabular-nums">
                              Enjoyment: {rec.enjoyment}/10
                            </span>
                          )}
                          {typeof rec.suggestedPosition === 'number' && (
                            <>
                              <span className="text-neutral-600" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-mono tabular-nums">
                                {isRu ? 'Примерная позиция' : 'Suggested rank'}: #
                                {rec.suggestedPosition}
                              </span>
                            </>
                          )}
                          {rec.proofChecklistConfirmed && (
                            <>
                              <span className="text-neutral-600" aria-hidden="true">
                                ·
                              </span>
                              <span className="text-neutral-400">
                                {isRu
                                  ? 'Подтверждено: FPS, CPS, клики, время'
                                  : 'Confirmed: FPS, CPS, clicks, time'}
                              </span>
                            </>
                          )}
                        </div>
                        {rec.notes && (
                          <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed break-words">
                            {rec.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={rec.videoUrl}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="h-9 px-3.5 border border-white/20 text-xs font-medium text-[#f5f5f5] hover:bg-[#f5f5f5] hover:text-[#090909] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <span>{isRu ? 'Видео' : 'Video'}</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDeleteRecord(rec.id)}
                          disabled={isBusy}
                          className="h-9 w-9 border border-white/12 text-neutral-400 hover:text-[#f5f5f5] hover:border-white/40 transition-colors cursor-pointer inline-flex items-center justify-center"
                          title={isRu ? 'Удалить заявку' : 'Delete record'}
                          aria-label={isRu ? 'Удалить заявку' : 'Delete record'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                      <input
                        type="text"
                        value={draft}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({
                            ...prev,
                            [rec.id]: e.target.value,
                          }))
                        }
                        placeholder={
                          isRu
                            ? 'Комментарий модератора (необязательно)'
                            : 'Reviewer note (optional)'
                        }
                        maxLength={300}
                        className="flex-1 h-9 px-3 bg-[#090909] border border-white/12 text-xs text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-white/40"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy || rec.status === 'rejected'}
                          onClick={() => handleReview(rec, 'rejected')}
                          className="h-9 px-4 border border-white/20 text-xs font-medium text-neutral-200 hover:border-white hover:text-[#f5f5f5] disabled:opacity-40 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>{isRu ? 'Отклонить' : 'Reject'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || rec.status === 'approved'}
                          onClick={() => handleReview(rec, 'approved')}
                          className="h-9 px-4 bg-[#f5f5f5] text-[#090909] text-xs font-semibold hover:bg-white disabled:opacity-40 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{isRu ? 'Принять' : 'Approve'}</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ---------- Section 2: Level Submissions Queue ---------- */}
      {section === 'submissions' && (
        <div className="space-y-6">
          <datalist id="rejection-reason-codes">
            <option value="2.5">
              {isRu
                ? 'Нехватка пруфов (нет чит-индикатора, кликов, CPS)'
                : 'Insufficient proof (missing cheat indicator, clicks, CPS)'}
            </option>
          </datalist>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex border border-white/12 bg-[#0d0d0d] p-1 overflow-x-auto max-w-full">
              {(
                [
                  { id: 'pending', label: isRu ? 'Ожидают' : 'Pending' },
                  { id: 'approved', label: isRu ? 'Принятые' : 'Approved' },
                  { id: 'rejected', label: isRu ? 'Отклонённые' : 'Rejected' },
                  { id: 'all', label: isRu ? 'Все' : 'All' },
                ] as { id: RecordFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    subFilter === tab.id
                      ? 'bg-[#f5f5f5] text-[#090909] font-semibold'
                      : 'text-neutral-400 hover:text-[#f5f5f5]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="text-xs font-mono text-neutral-500 tabular-nums">
              {isRu ? 'Показано' : 'Shown'}: {filteredSubmissions.length}
            </span>
          </div>

          {loading ? (
            <div className="h-28 border border-white/10 bg-[#0d0d0d] animate-pulse" />
          ) : filteredSubmissions.length === 0 ? (
            <div className="border border-white/12 bg-[#0c0c0c] px-6 py-16 text-center space-y-2">
              <h2 className="font-display text-lg font-semibold text-[#f5f5f5]">
                {isRu ? 'Предложенных уровней нет' : 'No level submissions'}
              </h2>
              <p className="text-sm text-neutral-400">
                {isRu
                  ? 'Заявки игроков на добавление челленджей появятся в этом разделе.'
                  : 'Player submissions for new challenges will appear in this section.'}
              </p>
            </div>
          ) : (
            <div className="border border-white/12 divide-y divide-white/10 bg-[#0d0d0d]">
              {filteredSubmissions.map((sub) => {
                const isBusy = busyId === sub.id;
                const isOpenVerSub = sub.category === 'open_ver';
                const draft = subNoteDrafts[sub.id] ?? sub.reviewerNote;
                return (
                  <article key={sub.id} className="p-5 sm:p-6 space-y-4">
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
                          <span className="font-mono text-[#f5f5f5] border border-white/25 px-1.5 py-0.5 text-[11px]">
                            {isOpenVerSub ? 'Open Ver' : 'Main List'}
                          </span>
                          <span>
                            {isRu ? 'От' : 'From'}: {sub.submitterName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-neutral-300">
                            {sub.discordHandle}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{statusLabel[sub.status]}</span>
                        </div>
                        <h3 className="font-display text-base sm:text-lg font-semibold text-[#f5f5f5]">
                          {sub.name}
                          {!isOpenVerSub && (
                            <>
                              {' '}
                              <span className="font-mono text-xs font-normal text-neutral-400 tabular-nums">
                                ~#{sub.suggestedPosition}
                              </span>
                            </>
                          )}
                        </h3>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
                          <span>Creator: {sub.creator}</span>
                          {!isOpenVerSub && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Verifier: {sub.verifier}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            ID {sub.gdLevelId}
                          </span>
                          {!isOpenVerSub && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {sub.lengthSeconds} {isRu ? 'сек' : 'sec'}
                              </span>
                              {sub.hasEndArt && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{isRu ? 'End Art (без смертей)' : 'End Art (safe)'}</span>
                                </>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!isOpenVerSub && sub.showcaseUrl && (
                          <a
                            href={sub.showcaseUrl}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="h-9 px-3 border border-white/20 text-xs text-[#f5f5f5] hover:bg-[#f5f5f5] hover:text-[#090909] transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <span>Showcase</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {!isOpenVerSub && sub.verificationUrl && (
                          <a
                            href={sub.verificationUrl}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="h-9 px-3 border border-white/20 text-xs text-[#f5f5f5] hover:bg-[#f5f5f5] hover:text-[#090909] transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <span>{isRu ? 'Верификация' : 'Verification'}</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteSubmission(sub)}
                          disabled={isBusy}
                          className="h-9 w-9 border border-white/12 text-neutral-400 hover:text-[#f5f5f5] hover:border-white/40 transition-colors cursor-pointer inline-flex items-center justify-center"
                          title={isRu ? 'Удалить заявку' : 'Delete submission'}
                          aria-label={isRu ? 'Удалить заявку' : 'Delete submission'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-1">
                      <input
                        type="text"
                        list="rejection-reason-codes"
                        value={subCodeDrafts[sub.id] ?? ''}
                        onChange={(e) =>
                          setSubCodeDrafts((prev) => ({
                            ...prev,
                            [sub.id]: e.target.value,
                          }))
                        }
                        placeholder={isRu ? 'Пункт (напр. 2.5)' : 'Code (e.g. 2.5)'}
                        aria-label={isRu ? 'Пункт причины отказа' : 'Rejection rule code'}
                        maxLength={40}
                        className="w-full sm:w-36 h-9 px-3 bg-[#090909] border border-white/12 text-xs font-mono text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-white/40 shrink-0"
                      />
                      <input
                        type="text"
                        value={draft}
                        onChange={(e) =>
                          setSubNoteDrafts((prev) => ({
                            ...prev,
                            [sub.id]: e.target.value,
                          }))
                        }
                        placeholder={
                          isRu
                            ? 'Причина отказа (напр. нету кликов)'
                            : 'Rejection reason (e.g. no clicks)'
                        }
                        aria-label={isRu ? 'Причина отказа' : 'Rejection reason'}
                        maxLength={250}
                        className="flex-1 h-9 px-3 bg-[#090909] border border-white/12 text-xs text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-white/40"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy || sub.status === 'rejected'}
                          onClick={() => handleRejectSubmission(sub)}
                          className="h-9 px-4 border border-white/20 text-xs font-medium text-neutral-200 hover:border-white hover:text-[#f5f5f5] disabled:opacity-40 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>{isRu ? 'Отклонить' : 'Reject'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy || sub.status === 'approved'}
                          onClick={() =>
                            isOpenVerSub
                              ? handleApproveOpenVerSubmission(sub)
                              : openApproveSubmissionForm(sub)
                          }
                          className="h-9 px-4 bg-[#f5f5f5] text-[#090909] text-xs font-semibold hover:bg-white disabled:opacity-40 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>
                            {isOpenVerSub
                              ? isRu
                                ? 'Принять в Open Ver'
                                : 'Accept to Open Ver'
                              : isRu
                                ? 'Принять в лист'
                                : 'Accept to list'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ---------- Section 3: Challenges CRUD ---------- */}
      {section === 'levels' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-neutral-400">
              {isRu
                ? 'Добавление своих и чужих уровней с проверкой правил (до 8 сек или безопасный End Art).'
                : 'Add your own or community challenges with rule checks (up to 8 sec or safe End Art).'}
            </p>
            <button
              type="button"
              onClick={openNewLevelForm}
              className="h-10 px-5 bg-[#f5f5f5] text-[#090909] text-xs font-semibold hover:bg-white transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{isRu ? 'Добавить челлендж' : 'Add challenge'}</span>
            </button>
          </div>

          {formOpen && (
            <form
              onSubmit={handleSaveLevel}
              className="border border-white/25 bg-[#0e0e0e] p-6 sm:p-7 space-y-5"
              noValidate
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
                <h2 className="font-display text-base font-semibold text-[#f5f5f5]">
                  {approvingSubmissionId
                    ? isRu
                      ? 'Поставить предложенный уровень в лист'
                      : 'Place submitted challenge on the list'
                    : editingLevelId
                      ? isRu
                        ? 'Редактировать челлендж'
                        : 'Edit challenge'
                      : isRu
                        ? 'Новый челлендж (свой или чужой)'
                        : 'New challenge'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    setApprovingSubmissionId(null);
                  }}
                  className="text-neutral-400 hover:text-[#f5f5f5] cursor-pointer"
                  aria-label={isRu ? 'Закрыть форму' : 'Close form'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs text-neutral-300" htmlFor="lvl-tier">
                    {isRu ? 'Категория *' : 'Category *'}
                  </label>
                  <select
                    id="lvl-tier"
                    value={form.category}
                    disabled={Boolean(approvingSubmissionId)}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        category: e.target.value === 'open_ver' ? 'open_ver' : 'main',
                        tier: 'main',
                      }))
                    }
                    className="w-full h-10 px-3 bg-[#090909] border border-white/15 text-sm text-[#f5f5f5] focus:outline-none focus:border-white disabled:opacity-60"
                  >
                    <option value="main">Main List</option>
                    {!approvingSubmissionId && (
                      <option value="open_ver">Open Ver</option>
                    )}
                  </select>
                </div>

                <div className="space-y-1.5 sm:col-span-1 lg:col-span-2">
                  <label className="block text-xs text-neutral-300" htmlFor="lvl-name">
                    {isRu ? 'Название *' : 'Name *'}
                  </label>
                  <input
                    id="lvl-name"
                    type="text"
                    maxLength={80}
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder={
                      form.category === 'open_ver'
                        ? isRu
                          ? 'Название уровня'
                          : 'Level name'
                        : isRu
                          ? 'Название челленджа'
                          : 'Challenge name'
                    }
                    className="w-full h-10 px-3 bg-[#090909] border border-white/15 text-sm text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs text-neutral-300" htmlFor="lvl-creator">
                    {isRu ? 'Создатель (Creator) *' : 'Creator *'}
                  </label>
                  <input
                    id="lvl-creator"
                    type="text"
                    maxLength={50}
                    value={form.creator}
                    onChange={(e) => setForm((p) => ({ ...p, creator: e.target.value }))}
                    className="w-full h-10 px-3 bg-[#090909] border border-white/15 text-sm text-[#f5f5f5] focus:outline-none focus:border-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs text-neutral-300" htmlFor="lvl-id">
                    {isRu ? 'ID (GD Level ID) *' : 'GD Level ID *'}
                  </label>
                  <input
                    id="lvl-id"
                    type="text"
                    inputMode="numeric"
                    maxLength={20}
                    value={form.gdLevelId}
                    onChange={(e) => setForm((p) => ({ ...p, gdLevelId: e.target.value }))}
                    placeholder="12345678"
                    className="w-full h-10 px-3 bg-[#090909] border border-white/15 text-sm font-mono text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-white"
                  />
                </div>

                {form.category === 'main' && (
                  <>
                    <div className="space-y-1.5">
                      <label className="block text-xs text-neutral-300" htmlFor="lvl-verifier">
                        {isRu ? 'Кто прошёл (Verifier) *' : 'Verifier *'}
                      </label>
                      <input
                        id="lvl-verifier"
                        type="text"
                        maxLength={50}
                        value={form.verifier}
                        onChange={(e) => setForm((p) => ({ ...p, verifier: e.target.value }))}
                        className="w-full h-10 px-3 bg-[#090909] border border-white/15 text-sm text-[#f5f5f5] focus:outline-none focus:border-white"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs text-neutral-300" htmlFor="lvl-pos">
                        {isRu ? 'Позиция (примерная / точная) *' : 'Position *'}
                      </label>
                      <input
                        id="lvl-pos"
                        type="number"
                        min={1}
                        max={5000}
                        value={form.position}
                        onChange={(e) => setForm((p) => ({ ...p, position: e.target.value }))}
                        className="w-full h-10 px-3 bg-[#090909] border border-white/15 text-sm font-mono text-[#f5f5f5] focus:outline-none focus:border-white"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs text-neutral-300" htmlFor="lvl-points">
                        {isRu ? 'Очки *' : 'Points *'}
                      </label>
                      <input
                        id="lvl-points"
                        type="number"
                        step="0.01"
                        min={0}
                        max={10000}
                        value={form.points}
                        onChange={(e) => setForm((p) => ({ ...p, points: e.target.value }))}
                        className="w-full h-10 px-3 bg-[#090909] border border-white/15 text-sm font-mono text-[#f5f5f5] focus:outline-none focus:border-white"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs text-neutral-300" htmlFor="lvl-length">
                        {isRu ? 'Длина (сек) *' : 'Length (sec) *'}
                      </label>
                      <input
                        id="lvl-length"
                        type="number"
                        step="0.1"
                        min={0.1}
                        max={600}
                        value={form.lengthSeconds}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, lengthSeconds: e.target.value }))
                        }
                        className="w-full h-10 px-3 bg-[#090909] border border-white/15 text-sm font-mono text-[#f5f5f5] focus:outline-none focus:border-white"
                      />
                    </div>

                    <div className="space-y-1.5 sm:col-span-2 lg:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-xs text-neutral-300" htmlFor="lvl-showcase">
                          {isRu ? 'Ссылка на showcase' : 'Showcase URL'}
                        </label>
                        <input
                          id="lvl-showcase"
                          type="url"
                          maxLength={500}
                          value={form.showcaseUrl}
                          onChange={(e) =>
                            setForm((p) => ({ ...p, showcaseUrl: e.target.value }))
                          }
                          placeholder="https://youtube.com/watch?v=..."
                          className="w-full h-10 px-3 bg-[#090909] border border-white/15 text-sm text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-white"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="block text-xs text-neutral-300" htmlFor="lvl-video">
                          {isRu ? 'Ссылка на верификацию' : 'Verification URL'}
                        </label>
                        <input
                          id="lvl-video"
                          type="url"
                          maxLength={500}
                          value={form.videoUrl}
                          onChange={(e) => setForm((p) => ({ ...p, videoUrl: e.target.value }))}
                          placeholder="https://youtube.com/watch?v=..."
                          className="w-full h-10 px-3 bg-[#090909] border border-white/15 text-sm text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-white"
                        />
                      </div>
                    </div>
                  </>
                )}
              </div>

              {form.category === 'main' && (
                <div className="border-t border-white/10 pt-4 space-y-2.5 text-xs text-neutral-300">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.hasEndArt}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          hasEndArt: e.target.checked,
                          endArtSafe: e.target.checked ? p.endArtSafe : true,
                        }))
                      }
                      className="accent-white w-4 h-4"
                    />
                    <span>
                      {isRu
                        ? 'После 8-й секунды идёт End Art'
                        : 'End Art appears after the 8th second'}
                      {needsEndArt && (
                        <span className="ml-1.5 text-[#f5f5f5] font-medium">
                          {isRu
                            ? '(обязательно для длины > 8 сек)'
                            : '(required for length > 8 sec)'}
                        </span>
                      )}
                    </span>
                  </label>

                  {form.hasEndArt && (
                    <label className="flex items-center gap-2.5 cursor-pointer pl-6">
                      <input
                        type="checkbox"
                        checked={form.endArtSafe}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, endArtSafe: e.target.checked }))
                        }
                        className="accent-white w-4 h-4"
                      />
                      <span>
                        {isRu
                          ? 'Подтверждаю: в End Art нет убийства игрока'
                          : 'Confirmed: no player kills in End Art'}
                      </span>
                    </label>
                  )}

                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isPublished}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, isPublished: e.target.checked }))
                      }
                      className="accent-white w-4 h-4"
                    />
                    <span>
                      {isRu
                        ? 'Опубликован в листе (виден всем игрокам)'
                        : 'Published on the list (visible to all players)'}
                    </span>
                  </label>
                </div>
              )}

              {form.category === 'open_ver' && (
                <p className="text-xs text-neutral-400 border-t border-white/10 pt-3">
                  {editingLevelId
                    ? isRu
                      ? 'Челлендж будет удалён из Main List и перенесён во вкладку Open ver (только название, ID и ник создателя).'
                      : 'This challenge will be removed from Main List and moved to Open ver (name, ID, and creator only).'
                    : isRu
                      ? 'Уровень будет добавлен во вкладку Open ver (только название, ID и ник создателя, без верификатора).'
                      : 'The level will be added to the Open ver tab (name, ID, and creator only; no verifier).'}
                </p>
              )}

              {formError && (
                <div
                  role="alert"
                  className="p-3 border border-white/35 bg-white/5 text-xs text-[#f5f5f5]"
                >
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    setApprovingSubmissionId(null);
                  }}
                  className="h-10 px-4 text-xs border border-white/15 text-neutral-300 hover:text-[#f5f5f5] cursor-pointer"
                >
                  {isRu ? 'Отмена' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={savingLevel}
                  className="h-10 px-6 bg-[#f5f5f5] text-[#090909] text-xs font-semibold hover:bg-white disabled:opacity-60 cursor-pointer"
                >
                  {savingLevel
                    ? isRu
                      ? 'Сохранение...'
                      : 'Saving...'
                    : approvingSubmissionId
                      ? isRu
                        ? 'Принять и поставить в лист'
                        : 'Accept & place on list'
                      : editingLevelId
                        ? form.category === 'open_ver'
                          ? isRu
                            ? 'Перенести в Open Ver'
                            : 'Move to Open Ver'
                          : isRu
                            ? 'Сохранить изменения'
                            : 'Save changes'
                        : form.category === 'open_ver'
                          ? isRu
                            ? 'Добавить в Open Ver'
                            : 'Add to Open Ver'
                          : isRu
                            ? 'Поставить в лист'
                            : 'Place on list'}
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="h-32 border border-white/10 bg-[#0d0d0d] animate-pulse" />
          ) : levels.length === 0 ? (
            <div className="border border-white/12 bg-[#0c0c0c] px-6 py-16 text-center space-y-2">
              <h2 className="font-display text-lg font-semibold text-[#f5f5f5]">
                {isRu ? 'В листе пока нет челленджей' : 'No challenges yet'}
              </h2>
              <p className="text-sm text-neutral-400">
                {isRu
                  ? 'Нажмите «Добавить челлендж», чтобы поставить первый уровень в рейтинг.'
                  : 'Click “Add challenge” to place the first level on the list.'}
              </p>
            </div>
          ) : (
            <div className="border border-white/12 divide-y divide-white/10 bg-[#0d0d0d]">
              {levels.map((lvl) => (
                <div
                  key={lvl.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <span className="font-mono text-lg font-medium text-[#f5f5f5] tabular-nums w-12 shrink-0">
                      #{String(lvl.position).padStart(2, '0')}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-display text-sm sm:text-base font-semibold text-[#f5f5f5] truncate">
                        {lvl.name}
                        {!lvl.isPublished && (
                          <span className="ml-2 text-xs font-sans font-normal text-neutral-500">
                            {isRu ? '(черновик)' : '(draft)'}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
                        <span>{lvl.creator}</span>
                        <span aria-hidden="true">·</span>
                        <span>Verifier: {lvl.verifier}</span>
                        <span aria-hidden="true">·</span>
                        <span>{TIER_LABEL[lvl.tier]}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {lvl.lengthSeconds} {isRu ? 'сек' : 'sec'}
                        </span>
                        {lvl.hasEndArt && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>End Art</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{lvl.points.toFixed(2)} pts</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditLevelForm(lvl)}
                      className="h-9 px-3 border border-white/20 text-xs text-[#f5f5f5] hover:bg-[#f5f5f5] hover:text-[#090909] transition-colors cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{isRu ? 'Изменить' : 'Edit'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteLevel(lvl)}
                      disabled={busyId === lvl.id}
                      className="h-9 w-9 border border-white/12 text-neutral-400 hover:text-[#f5f5f5] hover:border-white/40 transition-colors cursor-pointer inline-flex items-center justify-center"
                      aria-label={isRu ? `Удалить ${lvl.name}` : `Delete ${lvl.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ---------- Section 4: Open ver CRUD ---------- */}
      {section === 'open_ver' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-neutral-400">
              {isRu
                ? 'Уровни на открытой верификации: только название, ID и ник создателя.'
                : 'Open verification levels: name, GD Level ID, and creator only.'}
            </p>
            <button
              type="button"
              onClick={openNewOpenVerForm}
              className="h-10 px-5 bg-[#f5f5f5] text-[#090909] text-xs font-semibold hover:bg-white transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{isRu ? 'Добавить в Open ver' : 'Add to Open ver'}</span>
            </button>
          </div>

          {openVerFormOpen && (
            <form
              onSubmit={handleSaveOpenVer}
              className="border border-white/25 bg-[#0e0e0e] p-6 sm:p-7 space-y-5"
              noValidate
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
                <h2 className="font-display text-base font-semibold text-[#f5f5f5]">
                  {editingOpenVerId
                    ? isRu
                      ? 'Редактировать уровень Open ver'
                      : 'Edit Open ver level'
                    : isRu
                      ? 'Новый уровень на открытой верификации'
                      : 'New open verification level'}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setOpenVerFormOpen(false);
                    setEditingOpenVerId(null);
                  }}
                  className="text-neutral-400 hover:text-[#f5f5f5] cursor-pointer"
                  aria-label={isRu ? 'Закрыть форму' : 'Close form'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs text-neutral-300" htmlFor="ov-name">
                    {isRu ? 'Название уровня *' : 'Level name *'}
                  </label>
                  <input
                    id="ov-name"
                    type="text"
                    maxLength={80}
                    value={openVerName}
                    onChange={(e) => setOpenVerName(e.target.value)}
                    placeholder={isRu ? 'Название уровня' : 'Level name'}
                    className="w-full h-10 px-3 bg-[#090909] border border-white/15 text-sm text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs text-neutral-300" htmlFor="ov-id">
                    {isRu ? 'ID уровня *' : 'GD Level ID *'}
                  </label>
                  <input
                    id="ov-id"
                    type="text"
                    inputMode="numeric"
                    maxLength={20}
                    value={openVerGdId}
                    onChange={(e) => setOpenVerGdId(e.target.value)}
                    placeholder="12345678"
                    className="w-full h-10 px-3 bg-[#090909] border border-white/15 text-sm font-mono text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs text-neutral-300" htmlFor="ov-creator">
                    {isRu ? 'Ник создателя *' : 'Creator *'}
                  </label>
                  <input
                    id="ov-creator"
                    type="text"
                    maxLength={50}
                    value={openVerCreator}
                    onChange={(e) => setOpenVerCreator(e.target.value)}
                    placeholder={isRu ? 'Ник создателя' : 'Creator handle'}
                    className="w-full h-10 px-3 bg-[#090909] border border-white/15 text-sm text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-white"
                  />
                </div>
              </div>

              {openVerError && (
                <div
                  role="alert"
                  className="p-3 border border-white/35 bg-white/5 text-xs text-[#f5f5f5]"
                >
                  {openVerError}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setOpenVerFormOpen(false);
                    setEditingOpenVerId(null);
                  }}
                  className="h-10 px-4 text-xs border border-white/15 text-neutral-300 hover:text-[#f5f5f5] cursor-pointer"
                >
                  {isRu ? 'Отмена' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={savingOpenVer}
                  className="h-10 px-6 bg-[#f5f5f5] text-[#090909] text-xs font-semibold hover:bg-white disabled:opacity-60 cursor-pointer"
                >
                  {savingOpenVer
                    ? isRu
                      ? 'Сохранение...'
                      : 'Saving...'
                    : editingOpenVerId
                      ? isRu
                        ? 'Сохранить изменения'
                        : 'Save changes'
                      : isRu
                        ? 'Добавить'
                        : 'Add'}
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="h-28 border border-white/10 bg-[#0d0d0d] animate-pulse" />
          ) : openVerifications.length === 0 ? (
            <div className="border border-white/12 bg-[#0c0c0c] px-6 py-16 text-center space-y-2">
              <h2 className="font-display text-lg font-semibold text-[#f5f5f5]">
                {isRu ? 'Список Open ver пуст' : 'No Open ver levels yet'}
              </h2>
              <p className="text-sm text-neutral-400">
                {isRu
                  ? 'Нажмите «Добавить в Open ver», чтобы указать название, ID и ник создателя.'
                  : 'Click “Add to Open ver” to enter a level name, ID, and creator.'}
              </p>
            </div>
          ) : (
            <div className="border border-white/12 divide-y divide-white/10 bg-[#0d0d0d]">
              {openVerifications.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <span className="font-mono text-lg font-medium text-neutral-400 tabular-nums w-10 shrink-0">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-display text-sm sm:text-base font-semibold text-[#f5f5f5] truncate">
                        {item.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
                        <span>
                          {isRu ? `Создатель: ${item.creator}` : `Creator: ${item.creator}`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums text-neutral-300">
                          ID {item.gdLevelId}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditOpenVerForm(item)}
                      className="h-9 px-3 border border-white/20 text-xs text-[#f5f5f5] hover:bg-[#f5f5f5] hover:text-[#090909] transition-colors cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>{isRu ? 'Изменить' : 'Edit'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteOpenVer(item)}
                      disabled={busyId === item.id}
                      className="h-9 w-9 border border-white/12 text-neutral-400 hover:text-[#f5f5f5] hover:border-white/40 transition-colors cursor-pointer inline-flex items-center justify-center"
                      aria-label={isRu ? `Удалить ${item.name}` : `Delete ${item.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ---------- Section 5: Custom Player Titles ---------- */}
      {section === 'titles' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 space-y-4">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={playerSearch}
                  onChange={(e) => setPlayerSearch(e.target.value)}
                  placeholder={
                    isRu ? 'Поиск по @discord или нику...' : 'Search by @discord or name...'
                  }
                  aria-label={isRu ? 'Поиск игрока по Discord' : 'Search player by Discord'}
                  className="w-full h-10 pl-10 pr-4 bg-[#0e0e0e] border border-white/15 text-sm text-[#f5f5f5] placeholder:text-neutral-500 focus:outline-none focus:border-white transition-colors"
                />
              </div>
              {players.some((p) => p.uid === adminUid) && (
                <button
                  type="button"
                  onClick={() => {
                    const me = players.find((p) => p.uid === adminUid);
                    if (me) selectPlayerForTitle(me);
                  }}
                  className="h-10 px-4 border border-white/25 bg-[#0e0e0e] text-xs font-medium text-[#f5f5f5] hover:bg-[#f5f5f5] hover:text-[#090909] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isRu ? 'Мой профиль' : 'My profile'}
                </button>
              )}
            </div>

            {loading ? (
              <div className="h-48 border border-white/10 bg-[#0d0d0d] animate-pulse" />
            ) : filteredPlayers.length === 0 ? (
              <div className="border border-white/12 bg-[#0c0c0c] px-6 py-12 text-center text-sm text-neutral-400">
                {players.length === 0
                  ? isRu
                    ? 'В лидерборде пока нет игроков.'
                    : 'No players found on the leaderboard yet.'
                  : isRu
                    ? 'Игрок с таким Discord не найден.'
                    : 'No player matches this Discord handle.'}
              </div>
            ) : (
              <div className="border border-white/12 divide-y divide-white/10 bg-[#0d0d0d] max-h-[520px] overflow-y-auto">
                {filteredPlayers.map((player) => {
                  const isSelected = player.uid === selectedPlayerUid;
                  const isSelf = player.uid === adminUid;
                  return (
                    <button
                      key={player.uid}
                      type="button"
                      onClick={() => selectPlayerForTitle(player)}
                      className={`w-full text-left p-4 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-white/[0.09] border-l-2 border-l-[#f5f5f5]'
                          : 'hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-[#f5f5f5] truncate">
                            {player.displayName}
                          </span>
                          {isSelf && (
                            <span className="text-[11px] text-neutral-400 font-mono">
                              {isRu ? '(вы)' : '(you)'}
                            </span>
                          )}
                          {!player.isPublic && (
                            <span className="text-[11px] text-neutral-500 font-mono">
                              {isRu ? '(скрыт)' : '(hidden)'}
                            </span>
                          )}
                          <PlayerTitleBadge
                            title={player.title}
                            titleColor={player.titleColor}
                          />
                        </div>
                        <div className="font-mono text-xs text-neutral-400 truncate">
                          {player.discordHandle}
                          {player.gdUsername ? ` · GD: ${player.gdUsername}` : ''}
                        </div>
                      </div>
                      <span className="text-[11px] font-mono text-neutral-500 shrink-0">
                        {isSelected
                          ? isRu
                            ? 'Выбран'
                            : 'Selected'
                          : isRu
                            ? 'Изменить'
                            : 'Edit'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-6">
            {!selectedPlayer ? (
              <div className="border border-white/12 bg-[#0c0c0c] p-8 sm:p-10 text-center space-y-2 h-full flex flex-col items-center justify-center min-h-[260px]">
                <Award className="w-6 h-6 text-neutral-500 mb-1" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-[#f5f5f5]">
                  {isRu ? 'Выберите игрока' : 'Select a player'}
                </h2>
                <p className="text-xs text-neutral-400 max-w-xs leading-relaxed">
                  {isRu
                    ? 'Найдите игрока по @discord в списке слева или нажмите «Мой профиль», чтобы задать любой титул и цвет.'
                    : 'Find a player by @discord on the left or click “My profile” to assign a custom title and color.'}
                </p>
              </div>
            ) : (
              <form
                onSubmit={handleSavePlayerTitle}
                className="border border-white/20 bg-[#0e0e0e] p-6 sm:p-7 space-y-5"
                noValidate
              >
                <div className="border-b border-white/10 pb-4 space-y-1">
                  <div className="text-xs font-mono text-neutral-400">
                    {selectedPlayer.discordHandle}
                    {selectedPlayer.uid === adminUid
                      ? isRu
                        ? ' · вы'
                        : ' · you'
                      : ''}
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-display text-lg font-semibold text-[#f5f5f5]">
                      {selectedPlayer.displayName}
                    </h2>
                    <PlayerTitleBadge
                      title={titleDraft}
                      titleColor={titleColorDraft}
                      size="sm"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-player-title"
                    className="flex items-center justify-between text-xs text-neutral-300"
                  >
                    <span>{isRu ? 'Текст титула' : 'Title text'}</span>
                    <span className="font-mono text-neutral-500 tabular-nums">
                      {titleDraft.trim().length}/{TITLE_MAX}
                    </span>
                  </label>
                  <input
                    id="admin-player-title"
                    type="text"
                    maxLength={TITLE_MAX}
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    placeholder={
                      isRu ? 'Например: Owner, Creator, Pro...' : 'e.g. Owner, Creator, Pro...'
                    }
                    className="w-full h-10 px-3 bg-[#090909] border border-white/15 text-sm text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-white"
                  />
                </div>

                <div className="space-y-2.5">
                  <label
                    htmlFor="admin-title-color-hex"
                    className="block text-xs text-neutral-300"
                  >
                    {isRu ? 'Цвет титула (HEX)' : 'Title color (HEX)'}
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      aria-label={isRu ? 'Выбрать цвет титула' : 'Pick title color'}
                      value={sanitizeTitleColor(titleColorDraft) || DEFAULT_TITLE_COLOR}
                      onChange={(e) => setTitleColorDraft(e.target.value)}
                      className="w-11 h-10 bg-[#090909] border border-white/25 cursor-pointer p-0.5 shrink-0"
                    />
                    <input
                      id="admin-title-color-hex"
                      type="text"
                      maxLength={7}
                      value={titleColorDraft}
                      onChange={(e) => setTitleColorDraft(e.target.value)}
                      placeholder="#f5f5f5"
                      spellCheck={false}
                      className="w-36 h-10 px-3 bg-[#090909] border border-white/15 text-sm font-mono text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-white"
                    />
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {TITLE_COLOR_SWATCHES.map((swatch) => {
                      const active =
                        (sanitizeTitleColor(titleColorDraft) || DEFAULT_TITLE_COLOR) ===
                        swatch;
                      return (
                        <button
                          key={swatch}
                          type="button"
                          onClick={() => setTitleColorDraft(swatch)}
                          title={swatch}
                          aria-label={swatch}
                          className={`w-6 h-6 border transition-transform cursor-pointer ${
                            active
                              ? 'border-white scale-110'
                              : 'border-white/20 hover:border-white/60'
                          }`}
                          style={{ backgroundColor: swatch }}
                        />
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={handleClearPlayerTitle}
                    disabled={savingTitle || !selectedPlayer.title}
                    className="h-10 px-4 border border-white/20 text-xs text-neutral-300 hover:text-[#f5f5f5] hover:border-white/50 disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    {isRu ? 'Убрать титул' : 'Remove title'}
                  </button>
                  <button
                    type="submit"
                    disabled={savingTitle}
                    className="h-10 px-6 bg-[#f5f5f5] text-[#090909] text-xs font-semibold hover:bg-white disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {savingTitle
                      ? isRu
                        ? 'Сохранение...'
                        : 'Saving...'
                      : isRu
                        ? 'Сохранить титул'
                        : 'Save title'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ---------- Section 5: Announcements ---------- */}
      {section === 'announcements' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateAnnouncement}
            className="border border-white/20 bg-[#0e0e0e] p-6 sm:p-7 space-y-4"
            noValidate
          >
            <div className="border-b border-white/10 pb-3">
              <h2 className="font-display text-base font-semibold text-[#f5f5f5] inline-flex items-center gap-2">
                <Megaphone className="w-4 h-4" aria-hidden="true" />
                <span>{isRu ? 'Новый общий анонс' : 'New global announcement'}</span>
              </h2>
              <p className="text-xs text-neutral-400 mt-1">
                {isRu
                  ? 'Появится в звоночке у всех игроков. Анонсы о новых, удалённых и проверенных уровнях создаются автоматически.'
                  : 'Shown in the bell menu for all players. Announcements for added, removed, and reviewed levels are created automatically.'}
              </p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ann-title" className="block text-xs text-neutral-300">
                {isRu ? 'Заголовок *' : 'Title *'}
              </label>
              <input
                id="ann-title"
                type="text"
                maxLength={120}
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder={
                  isRu
                    ? 'Например: Обновление правил листа'
                    : 'e.g. List rules update'
                }
                className="w-full h-10 px-3 bg-[#090909] border border-white/15 text-sm text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-white"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ann-body" className="flex items-center justify-between text-xs text-neutral-300">
                <span>{isRu ? 'Текст сообщения' : 'Message'}</span>
                <span className="font-mono text-neutral-500 tabular-nums">{annBody.length}/400</span>
              </label>
              <textarea
                id="ann-body"
                rows={3}
                maxLength={400}
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder={isRu ? 'Подробности анонса...' : 'Announcement details...'}
                className="w-full p-3 bg-[#090909] border border-white/15 text-sm text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-white resize-none"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={postingAnn || !annTitle.trim()}
                className="h-10 px-6 bg-[#f5f5f5] text-[#090909] text-xs font-semibold hover:bg-white disabled:opacity-50 transition-colors cursor-pointer"
              >
                {postingAnn
                  ? isRu
                    ? 'Публикация...'
                    : 'Publishing...'
                  : isRu
                    ? 'Опубликовать анонс'
                    : 'Publish announcement'}
              </button>
            </div>
          </form>

          {notifications.length === 0 ? (
            <div className="border border-white/12 bg-[#0c0c0c] px-6 py-12 text-center text-sm text-neutral-400">
              {isRu
                ? 'Анонсов и уведомлений пока нет.'
                : 'No announcements or notifications yet.'}
            </div>
          ) : (
            <div className="border border-white/12 divide-y divide-white/10 bg-[#0d0d0d]">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  className="p-4 sm:p-5 flex items-start justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-[11px] font-mono text-neutral-500">
                      <span>
                        {n.scope === 'global'
                          ? isRu
                            ? 'Общий анонс'
                            : 'Global announcement'
                          : isRu
                            ? `Личное · ${n.recipientUid.slice(0, 8)}…`
                            : `Personal · ${n.recipientUid.slice(0, 8)}…`}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-[#f5f5f5] break-words">
                      {n.title}
                    </div>
                    {n.body && (
                      <p className="text-xs text-neutral-400 break-words leading-relaxed">
                        {n.body}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteNotification(n.id)}
                    disabled={busyId === n.id}
                    className="h-8 w-8 border border-white/12 text-neutral-400 hover:text-[#f5f5f5] hover:border-white/40 transition-colors cursor-pointer inline-flex items-center justify-center shrink-0"
                    title={isRu ? 'Удалить' : 'Delete'}
                    aria-label={isRu ? 'Удалить анонс' : 'Delete announcement'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
