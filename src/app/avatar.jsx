import { Avatar as Frame, AvatarFallback, AvatarImage, cn } from '@sharkord/ui';

const initialsOf = (name) =>
  name
    .trim()
    .split(' ')
    .slice(0, 2)
    .map((part) => [...part][0]?.toUpperCase() ?? '')
    .join('');

// as user-avatar of Sharkord draws it. groups and the like have no status
export const Avatar = ({ person: { name, avatarUrl, isOnline }, className, hasStatus = true }) => (
  <span className="relative block size-fit shrink-0">
    <Frame className={cn('size-8 bg-muted', className)}>
      {avatarUrl && <AvatarImage key={avatarUrl} src={avatarUrl} className="object-cover" />}
      <AvatarFallback className="bg-muted text-xs">{initialsOf(name)}</AvatarFallback>
    </Frame>
    {hasStatus && (
      <span
        className={cn(
          'absolute right-0 bottom-0 size-3 rounded-full border-2 border-card',
          isOnline ? 'bg-green-500' : 'bg-gray-500'
        )}
      />
    )}
  </span>
);
