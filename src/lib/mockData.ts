import { FileItem } from "@/components/FileCard";

export const mockFiles: FileItem[] = [
  {
    id: "1",
    name: "Java Programming Setup",
    type: "image",
    size: "2.4 MB",
    uploadDate: "2 hours ago",
    thumbnail: "photo-1461749280684-dccba630e2f6",
    tags: ["programming", "java", "setup"],
    favorite: true
  },
  {
    id: "2",
    name: "Web Development Code",
    type: "image",
    size: "1.8 MB",
    uploadDate: "5 hours ago",
    thumbnail: "photo-1487058792275-0ad4aaf24ca7",
    tags: ["web", "html", "css", "javascript"],
    favorite: false
  },
  {
    id: "3",
    name: "MacBook Development",
    type: "image",
    size: "3.2 MB",
    uploadDate: "1 day ago",
    thumbnail: "photo-1486312338219-ce68d2c6f44d",
    tags: ["macbook", "development", "workspace"],
    favorite: true
  },
  {
    id: "4",
    name: "Laptop on Surface",
    type: "image",
    size: "2.1 MB",
    uploadDate: "1 day ago",
    thumbnail: "photo-1531297484001-80022131f5a1",
    tags: ["laptop", "minimal", "workspace"],
    favorite: false
  },
  {
    id: "5",
    name: "AI Robot Concept",
    type: "image",
    size: "4.5 MB",
    uploadDate: "2 days ago",
    thumbnail: "photo-1485827404703-89b55fcc595e",
    tags: ["ai", "robot", "technology", "future"],
    favorite: true
  },
  {
    id: "6",
    name: "Matrix Code",
    type: "image",
    size: "3.8 MB",
    uploadDate: "3 days ago",
    thumbnail: "photo-1526374965328-7f61d4dc18c5",
    tags: ["matrix", "code", "cyberpunk", "hacker"],
    favorite: false
  },
  {
    id: "7",
    name: "Design Stylus",
    type: "image",
    size: "1.9 MB",
    uploadDate: "3 days ago",
    thumbnail: "photo-1473091534298-04dcbce3278c",
    tags: ["design", "stylus", "tablet", "creative"],
    favorite: false
  },
  {
    id: "8",
    name: "MacBook Code Editor",
    type: "image",
    size: "2.7 MB",
    uploadDate: "4 days ago",
    thumbnail: "photo-1498050108023-c5249f4df085",
    tags: ["macbook", "code", "programming", "editor"],
    favorite: true
  },
  {
    id: "9",
    name: "iMac Workspace",
    type: "image",
    size: "5.1 MB",
    uploadDate: "5 days ago",
    thumbnail: "photo-1483058712412-4245e9b90334",
    tags: ["imac", "workspace", "clean", "minimal"],
    favorite: false
  },
  {
    id: "10",
    name: "Evening Lights",
    type: "image",
    size: "6.2 MB",
    uploadDate: "1 week ago",
    thumbnail: "photo-1500673922987-e212871fec22",
    tags: ["lights", "evening", "atmosphere", "mood"],
    favorite: true
  },
  {
    id: "11",
    name: "Project Documentation.pdf",
    type: "document",
    size: "1.2 MB",
    uploadDate: "2 days ago",
    tags: ["documentation", "project", "pdf"],
    favorite: false
  },
  {
    id: "12",
    name: "Demo Video.mp4",
    type: "video",
    size: "45.8 MB",
    uploadDate: "1 week ago",
    tags: ["demo", "video", "presentation"],
    favorite: true
  },
  {
    id: "13",
    name: "Background Music.mp3",
    type: "audio",
    size: "8.4 MB",
    uploadDate: "3 days ago",
    tags: ["music", "background", "audio"],
    favorite: false
  }
];

export const getFilesByType = (type?: FileItem['type']) => {
  if (!type) return mockFiles;
  return mockFiles.filter(file => file.type === type);
};

export const getFavoriteFiles = () => {
  return mockFiles.filter(file => file.favorite);
};

export const getRecentFiles = (limit: number = 5) => {
  return mockFiles.slice(0, limit);
};

export const getAllTags = () => {
  const tags = mockFiles.flatMap(file => file.tags);
  const tagCounts = tags.reduce((acc, tag) => {
    acc[tag] = (acc[tag] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);
  
  return Object.entries(tagCounts)
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count);
};