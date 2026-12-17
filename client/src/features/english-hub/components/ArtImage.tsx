import { IoImageOutline } from 'react-icons/io5';
import { resolveAssetUrl } from '../../../utils/api';
import { cx } from '../../../ui/cx';
import styles from './ArtImage.module.css';

type Props = {
  src: string;
  className?: string;
  /** Pictures here are decorative unless a caller says otherwise. */
  alt?: string;
};

/** Admin-uploaded artwork; a soft placeholder stands in until the image is added (#926). */
export function ArtImage({ src, className, alt = '' }: Props) {
  const url = src ? resolveAssetUrl(src) : '';
  if (!url) {
    return (
      <div className={cx(styles.placeholder, className)} aria-hidden>
        <IoImageOutline />
      </div>
    );
  }
  return <img className={cx(styles.image, className)} src={url} alt={alt} aria-hidden={alt ? undefined : true} loading="lazy" />;
}
