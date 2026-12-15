import { HugeiconsIcon } from '@hugeicons/react-native';
import Image01Icon from '@hugeicons/core-free-icons/dist/esm/Image01Icon';

const Image = ({ size = 24, color = 'currentColor', strokeWidth = 1.5 }) => {
  return (
    <HugeiconsIcon
      icon={Image01Icon}
      size={size}
      color={color}
      strokeWidth={strokeWidth}
    />
  );
};

export default Image;
