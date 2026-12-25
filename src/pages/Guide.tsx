import { useState, useMemo, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { AppLayout } from "@/components/layout/AppLayout";
import { useAuth } from "@/hooks/useAuth";
import { useUserSettings } from "@/hooks/useUserSettings";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Search, Plus, Save, X, BookOpen } from "lucide-react";
import { GuideSectionCard } from "@/components/guide/GuideSectionCard";
import { useGuideFavorites } from "@/hooks/useGuideFavorites";
import { usePagination } from "@/hooks/usePagination";
import { PaginationControls } from "@/components/ui/pagination-controls";
import { RichTextEditor } from "@/components/ui/rich-text-editor";

interface GuideSection {
  id: string;
  title: string;
  content: string;
  sort_order: number;
  default_for_new_users: boolean;
  created_at: string;
  updated_at: string;
}

export default function Guide() {
  const { loading: authLoading, isAdmin: admin, session } = useAuth();
  const isAdmin = admin && !(import.meta.env.VITE_COTTAGE_PRODUCTION === "yes");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editContent, setEditContent] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");
  const [newDefaultForNewUsers, setNewDefaultForNewUsers] = useState(false);
  const [editDefaultForNewUsers, setEditDefaultForNewUsers] = useState(false);

  const {
    favorites,
    isFavorite,
    getFavorite,
    canAddMore,
    toggleFavorite,
    toggleShowOnDashboard,
    reorderFavorites,
    favoriteSectionIds,
  } = useGuideFavorites(session?.user?.id);

  // Scroll to section if query param is present
  useEffect(() => {
    const sectionId = searchParams.get('section');
    if (sectionId) {
      setTimeout(() => {
        const element = document.getElementById(`section-${sectionId}`);
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 100);
    }
  }, [searchParams]);

  // Fetch guide sections
  const { data: sections = [], isLoading } = useQuery({
    queryKey: ['guide-sections'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('guide_sections')
        .select('*')
        .order('sort_order', { ascending: true });
      
      if (error) throw error;
      return data as GuideSection[];
    },
  });

  // Organize sections: favorites first (in user's order), then rest
  const organizedSections = useMemo(() => {
    const favoritedSections = favorites
      .map(fav => sections.find(s => s.id === fav.section_id))
      .filter((s): s is GuideSection => s !== undefined);
    
    const nonFavoritedSections = sections.filter(
      s => !favoriteSectionIds.includes(s.id)
    );
    
    return [...favoritedSections, ...nonFavoritedSections];
  }, [sections, favorites, favoriteSectionIds]);

  // Filter sections based on search
  const filteredSections = useMemo(() => {
    if (!searchQuery.trim()) return organizedSections;
    
    const query = searchQuery.toLowerCase();
    return organizedSections.filter(section => 
      section.title.toLowerCase().includes(query) ||
      section.content.toLowerCase().includes(query)
    );
  }, [organizedSections, searchQuery]);

  // User settings for pagination
  const { settings: userSettings, updatePageSize } = useUserSettings(session?.user?.id);
  
  // Pagination
  const pagination = usePagination(filteredSections, { 
    initialPageSize: userSettings.page_size, 
    pageSizeOptions: [5, 10, 20],
    onPageSizeChange: updatePageSize,
  });
  const addMutation = useMutation({
    mutationFn: async ({ title, content, default_for_new_users }: { title: string; content: string; default_for_new_users: boolean }) => {
      const maxOrder = sections.reduce((max, s) => Math.max(max, s.sort_order), -1);
      const { error } = await supabase
        .from('guide_sections')
        .insert({ title, content, sort_order: maxOrder + 1, default_for_new_users });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['guide-sections'] });
      setIsAdding(false);
      setNewTitle("");
      setNewContent("");
      setNewDefaultForNewUsers(false);
      toast({ title: "Section added", description: "Guide section has been created." });
    },
    onError: (error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: async ({ id, title, content, default_for_new_users }: { id: string; title: string; content: string; default_for_new_users: boolean }) => {
      const { error } = await supabase
        .from('guide_sections')
        .update({ title, content, default_for_new_users })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['guide-sections'] });
      setEditingId(null);
      toast({ title: "Section updated", description: "Guide section has been saved." });
    },
    onError: (error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('guide_sections')
        .delete()
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['guide-sections'] });
      toast({ title: "Section deleted", description: "Guide section has been removed." });
    },
    onError: (error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  // Admin reorder mutation
  const reorderMutation = useMutation({
    mutationFn: async ({ id, newOrder }: { id: string; newOrder: number }) => {
      const { error } = await supabase
        .from('guide_sections')
        .update({ sort_order: newOrder })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['guide-sections'] });
    },
    onError: (error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const handleAdminMove = async (sectionId: string, direction: 'up' | 'down') => {
    // Only work with non-favorited sections for admin ordering
    const nonFavoritedSections = sections.filter(s => !favoriteSectionIds.includes(s.id));
    const currentIndex = nonFavoritedSections.findIndex(s => s.id === sectionId);
    if (currentIndex === -1) return;

    const newIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;
    if (newIndex < 0 || newIndex >= nonFavoritedSections.length) return;

    const currentSection = nonFavoritedSections[currentIndex];
    const swapSection = nonFavoritedSections[newIndex];

    // Swap sort orders
    await reorderMutation.mutateAsync({ id: currentSection.id, newOrder: swapSection.sort_order });
    await reorderMutation.mutateAsync({ id: swapSection.id, newOrder: currentSection.sort_order });
  };

  const startEditing = (section: GuideSection) => {
    setEditingId(section.id);
    setEditTitle(section.title);
    setEditContent(section.content);
    setEditDefaultForNewUsers(section.default_for_new_users);
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditTitle("");
    setEditContent("");
    setEditDefaultForNewUsers(false);
  };

  const saveEdit = () => {
    if (!editingId || !editTitle.trim() || !editContent.trim()) return;
    updateMutation.mutate({ id: editingId, title: editTitle, content: editContent, default_for_new_users: editDefaultForNewUsers });
  };

  const handleAdd = () => {
    if (!newTitle.trim() || !newContent.trim()) return;
    addMutation.mutate({ title: newTitle, content: newContent, default_for_new_users: newDefaultForNewUsers });
  };

  const getFavoritePosition = (sectionId: string): number => {
    return favorites.findIndex(f => f.section_id === sectionId);
  };

  if (authLoading || isLoading) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-64">
          <div className="text-muted-foreground">Loading...</div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-2">
        {/* Header + Search */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-foreground">
            Guest Guide
          </h1>
          
          {isAdmin && (
            <Button size="sm" onClick={() => setIsAdding(true)} disabled={isAdding} className="h-8">
              <Plus className="h-4 w-4 mr-1" />
              Add Section
            </Button>
          )}
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9"
          />
        </div>

        {/* Add New Section Form */}
        {isAdding && isAdmin && (
          <Card className="border-primary">
            <CardHeader>
              <CardTitle className="text-lg">New Section</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Input
                placeholder="Section title..."
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
              />
              <RichTextEditor
                value={newContent}
                onChange={setNewContent}
                placeholder="Write your guide content here..."
                minHeight="180px"
              />
              <div className="flex items-center gap-2">
                <Switch
                  id="new-default-for-new-users"
                  checked={newDefaultForNewUsers}
                  onCheckedChange={setNewDefaultForNewUsers}
                />
                <Label htmlFor="new-default-for-new-users" className="text-sm cursor-pointer">
                  Default favorite for new users
                </Label>
              </div>
              <div className="flex gap-2">
                <Button onClick={handleAdd} disabled={addMutation.isPending}>
                  <Save className="h-4 w-4 mr-2" />
                  Save
                </Button>
                <Button variant="outline" onClick={() => { setIsAdding(false); setNewTitle(""); setNewContent(""); setNewDefaultForNewUsers(false); }}>
                  <X className="h-4 w-4 mr-2" />
                  Cancel
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Guide Sections */}
        <div className="space-y-2">
          {filteredSections.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-8 text-center">
                <BookOpen className="h-10 w-10 text-muted-foreground mb-3" />
                {searchQuery ? (
                  <>
                    <h3 className="font-bold">No results found</h3>
                    <p className="text-sm text-muted-foreground">Try a different search term</p>
                  </>
                ) : (
                  <>
                    <h3 className="font-bold">No guide sections yet</h3>
                    <p className="text-sm text-muted-foreground">
                      {isAdmin ? "Add your first section" : "Check back later"}
                    </p>
                  </>
                )}
              </CardContent>
            </Card>
          ) : (
            pagination.paginatedItems.map((section) => {
              const favoritePos = getFavoritePosition(section.id);
              const isSectionFavorite = isFavorite(section.id);
              const nonFavoritedSections = sections.filter(s => !favoriteSectionIds.includes(s.id));
              const adminIndex = nonFavoritedSections.findIndex(s => s.id === section.id);

              return (
                <div key={section.id} id={`section-${section.id}`}>
                  <GuideSectionCard
                    section={section}
                    isAdmin={isAdmin}
                    isFavorite={isSectionFavorite}
                    favorite={getFavorite(section.id)}
                    canAddMoreFavorites={canAddMore}
                    isEditing={editingId === section.id}
                    editTitle={editTitle}
                    editContent={editContent}
                    editDefaultForNewUsers={editDefaultForNewUsers}
                    searchQuery={searchQuery}
                    onStartEdit={() => startEditing(section)}
                    onCancelEdit={cancelEditing}
                    onSaveEdit={saveEdit}
                    onSetEditTitle={setEditTitle}
                    onSetEditContent={setEditContent}
                    onSetEditDefaultForNewUsers={setEditDefaultForNewUsers}
                    onDelete={() => deleteMutation.mutate(section.id)}
                    onToggleFavorite={() => toggleFavorite(section.id)}
                    onToggleShowOnDashboard={() => toggleShowOnDashboard(section.id)}
                    onMoveFavoriteUp={() => reorderFavorites(section.id, 'up')}
                    onMoveFavoriteDown={() => reorderFavorites(section.id, 'down')}
                    canMoveFavoriteUp={favoritePos > 0}
                    canMoveFavoriteDown={favoritePos >= 0 && favoritePos < favorites.length - 1}
                    onAdminMoveUp={() => handleAdminMove(section.id, 'up')}
                    onAdminMoveDown={() => handleAdminMove(section.id, 'down')}
                    canAdminMoveUp={!isSectionFavorite && adminIndex > 0}
                    canAdminMoveDown={!isSectionFavorite && adminIndex >= 0 && adminIndex < nonFavoritedSections.length - 1}
                    isPending={updateMutation.isPending || deleteMutation.isPending}
                  />
                </div>
              );
            })
          )}
        </div>

        {/* Pagination Controls */}
        {filteredSections.length > 0 && (
          <PaginationControls
            currentPage={pagination.currentPage}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            startIndex={pagination.startIndex}
            endIndex={pagination.endIndex}
            pageSize={pagination.pageSize}
            pageSizeOptions={pagination.pageSizeOptions}
            canGoNext={pagination.canGoNext}
            canGoPrev={pagination.canGoPrev}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
            onNextPage={pagination.nextPage}
            onPrevPage={pagination.prevPage}
            onFirstPage={pagination.goToFirstPage}
            onLastPage={pagination.goToLastPage}
            compact
          />
        )}
      </div>
    </AppLayout>
  );
}
