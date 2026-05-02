import React from 'react';
import { Card } from '../Card';

export const Explore: React.FC = () => {
  return (
    <div className="flex-column-gap">
      <h2 className="display-sm">Explore Method</h2>
      <p className="body-md">Discover new learning pathways.</p>
      
      <Card variant="lowest">
        <h3 className="title-md">Recommended Modules</h3>
        <p className="body-sm">Based on your recent activity, we think you'd love these topics.</p>
        <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
          <Card variant="base" style={{ flex: 1 }}>Deep Dive: Attention</Card>
          <Card variant="base" style={{ flex: 1 }}>Basics of Perception</Card>
        </div>
      </Card>
    </div>
  );
};
