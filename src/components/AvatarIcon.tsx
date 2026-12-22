import React from 'react';
import {
  Compass,
  Crown,
  Diamond,
  Flame,
  Flower2,
  Moon,
  PawPrint,
  Shield,
  Star,
  Zap,
} from 'lucide-react';
import type { AvatarId } from '../types/game';

interface AvatarIconProps {
  avatarId?: AvatarId;
  className?: string;
  size?: number;
}

export const AvatarIcon: React.FC<AvatarIconProps> = ({
  avatarId = 'moon',
  className = '',
  size = 20,
}) => {
  const props = { size, className, strokeWidth: 2 };
  switch (avatarId) {
    case 'crown':
      return <Crown {...props} />;
    case 'star':
      return <Star {...props} />;
    case 'flame':
      return <Flame {...props} />;
    case 'diamond':
      return <Diamond {...props} />;
    case 'bolt':
      return <Zap {...props} />;
    case 'shield':
      return <Shield {...props} />;
    case 'lotus':
      return <Flower2 {...props} />;
    case 'compass':
      return <Compass {...props} />;
    case 'paw':
      return <PawPrint {...props} />;
    case 'moon':
    default:
      return <Moon {...props} />;
  }
};
