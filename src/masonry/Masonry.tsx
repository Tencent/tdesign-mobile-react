import React from 'react';
import classNames from 'classnames';
import { TdMasonryProps } from './type';
import { StyledProps } from '../common';
import { usePrefixClass } from '../hooks/useClass';

export interface MasonryProps extends TdMasonryProps, StyledProps {}

const Masonry: React.FC<MasonryProps> = (props) => {
  const { className, style } = props;
  const masonryClass = usePrefixClass('masonry');

  return <div className={classNames(masonryClass, className)} style={style}></div>;
};

export default Masonry;
