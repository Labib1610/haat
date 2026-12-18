import { Link } from 'react-router-dom';
import { Empty } from '../components/ui';

export default function NotFound() {
  return <Empty title="This page doesn't exist" action={<Link to="/" className="btn btn-primary">Go to the homepage</Link>}>Check the address, or search the shop for what you need.</Empty>;
}
