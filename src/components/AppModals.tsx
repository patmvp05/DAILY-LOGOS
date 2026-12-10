import { lazy, Suspense } from 'react';
import { useUi, type Overlay } from '../state/ui';

const SettingsModal = lazy(() => import('./modals/SettingsModal'));
const HistoryModal = lazy(() => import('./modals/HistoryModal'));
const ProverbModal = lazy(() => import('./modals/ProverbModal'));
const ScriptureSprintModal = lazy(() => import('./modals/ScriptureSprintModal'));
const ReaderModal = lazy(() => import('./modals/ReaderModal'));
const BookSelectorModal = lazy(() => import('./modals/BookSelectorModal'));
const CategoryPlanModal = lazy(() => import('./modals/CategoryPlanModal'));
const BookFinishedModal = lazy(() => import('./modals/BookFinishedModal'));
const DevotionalReaderModal = lazy(() => import('./modals/DevotionalReaderModal'));
const DevotionalModal = lazy(() => import('./modals/DevotionalModal'));

function Modal({ overlay: o }: { overlay: Overlay }) {
  switch (o.kind) {
    case 'settings': return <SettingsModal />;
    case 'history': return <HistoryModal />;
    case 'proverb': return <ProverbModal />;
    case 'sprint': return <ScriptureSprintModal />;
    case 'reader': return <ReaderModal categoryId={o.categoryId} />;
    case 'bookPicker': return <BookSelectorModal categoryId={o.categoryId} />;
    case 'plan': return <CategoryPlanModal categoryId={o.categoryId} />;
    case 'bookFinished': return <BookFinishedModal overlay={o} />;
    case 'devotional': return <DevotionalReaderModal id={o.id} slug={o.slug} name={o.name} />;
    case 'externalDevotional': return <DevotionalModal name={o.name} url={o.url} />;
  }
}

/** The one open overlay, if any. */
export default function AppModals() {
  const { overlay } = useUi();
  if (!overlay) return null;
  return (
    <Suspense fallback={null}>
      <Modal overlay={overlay} />
    </Suspense>
  );
}
