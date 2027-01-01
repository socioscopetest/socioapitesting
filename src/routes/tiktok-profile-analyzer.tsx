import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/tiktok-profile-analyzer')({
  beforeLoad: () => { throw redirect({ to: '/profile-content-analyzer', replace: true }); },
});
