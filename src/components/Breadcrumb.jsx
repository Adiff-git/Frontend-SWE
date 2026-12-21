import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import houseIcon from '../assets/account/house.svg';
import './Breadcrumb.css';

export default function Breadcrumb({ items = [], className = '', ...props }) {
  const classes = className ? `breadcrumb ${className}` : 'breadcrumb';

  return (
    <nav className={classes} aria-label="Đường dẫn điều hướng" {...props}>
      <Link to="/" className="breadcrumb__link breadcrumb__home">
        <img src={houseIcon} alt="" className="breadcrumb__icon" width="14" height="14" />
        <span>Trang chủ</span>
      </Link>
      {items.map((item, index) => {
        const isCurrent = index === items.length - 1;
        return (
          <Fragment key={`${item.label}-${index}`}>
            <span className="breadcrumb__separator" aria-hidden="true">/</span>
            {isCurrent ? (
              <span className="breadcrumb__current" aria-current="page">{item.label}</span>
            ) : item.to ? (
              <Link to={item.to} className="breadcrumb__link">{item.label}</Link>
            ) : (
              <span className="breadcrumb__item">{item.label}</span>
            )}
          </Fragment>
        );
      })}
    </nav>
  );
}
