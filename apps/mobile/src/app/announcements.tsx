import { Redirect, useLocalSearchParams } from 'expo-router';

export default function AnnouncementLink() {
  const { post } = useLocalSearchParams<{ post?: string }>();
  return <Redirect href={{ pathname: '/meetings', params: { view: 'announcements', post: post ?? '', project: '' } }} />;
}
