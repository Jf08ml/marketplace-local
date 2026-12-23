import { Alert } from '@/components/ui/alert';
import type { PanelContext } from '@/features/panel/load-panel';
import { PanelShell } from '@/features/panel/panel-shell';

/** Páginas de edición abiertas por un empleado. La API también lo rechaza. */
export function NoManageAccess({ panel }: { panel: PanelContext }) {
  return (
    <PanelShell panel={panel} section="negocios" title="Negocios">
      <Alert tone="warning">
        Solo los propietarios y administradores pueden modificar los negocios.
      </Alert>
    </PanelShell>
  );
}
