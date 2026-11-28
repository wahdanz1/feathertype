import { useSyncExternalStore } from 'react';
import { Button } from '../Button';
import { Flex } from '../ui/Layout';
import { applyUpdate, getUpdateStatus, subscribeUpdateStatus } from '../../lib/appUpdate';

const MESSAGES = {
  ready: 'A new version of FeatherType is ready.',
  blocked: 'A new version is ready. Save or close unsaved tabs to reload.',
};

export function UpdatePrompt() {
  const status = useSyncExternalStore(subscribeUpdateStatus, getUpdateStatus);
  if (status === 'none') return null;

  return (
    <Flex gap={3} role="status" className="update-prompt panel">
      <span className="text-secondary">{MESSAGES[status]}</span>
      <Button variant="primary" size="sm" disabled={status === 'blocked'} onClick={() => void applyUpdate()}>
        Reload
      </Button>
    </Flex>
  );
}
