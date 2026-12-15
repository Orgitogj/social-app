import { HugeiconsIcon } from '@hugeicons/react-native';
import Call02Icon from '@hugeicons/core-free-icons/dist/esm/Call02Icon';

const Call = ({ size = 24, color = 'currentColor', strokeWidth = 1.5 }) => {
  return (
    <HugeiconsIcon
      icon={Call02Icon}
      size={size}
      color={color}
      strokeWidth={strokeWidth}
    />
  );
};

export default Call;
