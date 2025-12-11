// Choose an IPC API depending on environment and nodeIntegration/contextIsolation
const electronAPILocal = (typeof window !== 'undefined' && window.electronAPI)
    ? window.electronAPI
    : (typeof require === 'function' ? (() => {
        try {
            const { ipcRenderer } = require('electron');
            return {
                saveNotes: (notes) => ipcRenderer.invoke('save-notes', notes),
                loadNotes: () => ipcRenderer.invoke('load-notes'),
                exportNote: (note) => ipcRenderer.invoke('export-note', note),
                importNotesFile: () => ipcRenderer.invoke('import-notes-file'),
            };
        } catch (e) {
            return null;
        }
    })() : null);

class NotesApp {
    constructor() {
        this.notes = [];
        this.currentNoteId = null;
        this.autoSaveTimeout = null;
        this.initializeElements();
        this.attachEventListeners();
        this.loadNotesFromElectron();
    }

    initializeElements() {
        this.notesList = document.getElementById('notesList');
        this.noteTitle = document.getElementById('noteTitle');
        this.noteContent = document.getElementById('noteContent');
        this.searchBox = document.getElementById('searchBox');
        this.newNoteBtn = document.getElementById('newNoteBtn');
        this.deleteBtn = document.getElementById('deleteBtn');
        this.exportBtn = document.getElementById('exportBtn');
        this.lastSaved = document.getElementById('lastSaved');
    }

    attachEventListeners() {
        this.newNoteBtn.addEventListener('click', () => this.createNewNote());
        this.deleteBtn.addEventListener('click', () => this.deleteCurrentNote());
        this.exportBtn.addEventListener('click', () => this.exportCurrentNote());
        this.searchBox.addEventListener('input', (e) => this.searchNotes(e.target.value));
        this.noteTitle.addEventListener('input', () => this.scheduleAutoSave());
        this.noteContent.addEventListener('input', () => {
            this.scheduleAutoSave();
        });
        document.getElementById('previewBtn')?.addEventListener('click', () => {
            this.previewNote();
        });
    }

    loadNotes() {
        console.log('loading notes');
        const stored = localStorage.getItem('notes');
        console.log('stored data:', stored);

        if (stored) {
            try {
                const notes = JSON.parse(stored);
                console.log('loaded notes:', notes);
                return notes;
            } catch (e) {
                console.error('Error loading notes:', e);
                return [];
            }
        }

        // create default note
        console.log('No stored notes, creating default');
        return [{
            id: this.generateId(),
            title: 'Welcome to Notes',
            content: 'This is your first note. Start typing to create more notes!\n\n- Use the "New Note" button to create a new note.\n- Use the search box to find notes quickly.\n- Your notes are saved automatically.',
        }];
    }

    async loadNotesFromElectron() {
        try {
            if (electronAPILocal) {
                this.notes = await electronAPILocal.loadNotes();
                
                // create default note if empty
                if (this.notes.length === 0) {
                    this.notes = [{
                        id: this.generateId(),
                        title: 'Welcome to Notes Desktop',
                        content: 'Using Electron',
                    }];
                    await this.saveNotes();
                }
            }
            // If no electronAPI is present (for example when running in a browser
            // or when preload/contextBridge isn't wired), fall back to localStorage
            // loader so the app still works and autosave updates the UI.
            else {
                this.notes = this.loadNotes();
            }
            this.renderNotesList();
            if (this.notes.length > 0) {
                this.selectNote(this.notes[0].id);
            }
        } catch (error) {
            console.error('Error loading notes:', error);
        }
    }

    async saveNotes() {
        try {
            if (electronAPILocal) {
                // use Electron file storage
                const result = await electronAPILocal.saveNotes(this.notes);
                if (result && result.success) {
                    this.lastSaved.textContent = `Saved at ${new Date().toLocaleTimeString()}`;
                    return true;
                }
            }
            // If no electronAPI available, persist to localStorage as a safe
            // fallback so autosave completes and the UI reflects the saved state.
            else {
                localStorage.setItem('notes', JSON.stringify(this.notes));
                this.lastSaved.textContent = `Saved at ${new Date().toLocaleTimeString()}`;
                return true;
            }
        } catch (e) {
            console.error('Error saving notes:', e);
            this.lastSaved.textContent = 'Error saving';
            return false;
        }
    }

    generateId() {
        return 'note_' + Date.now();
    }

    createNewNote() {
        const newNote = {
            id: this.generateId(),
            title: 'Untitled Note',
            content: ''
        };
        
        this.notes.unshift(newNote);
        this.saveNotes();
        this.renderNotesList();
        this.selectNote(newNote.id);
    }

    selectNote(noteId) {
        const note = this.notes.find(n => n.id === noteId);
        if (!note) return;

        this.currentNoteId = noteId;
        this.noteTitle.value = note.title;
        this.noteContent.value = note.content;
        this.renderNotesList();
    }

    scheduleAutoSave() {
        if (this.autoSaveTimeout) {
            clearTimeout(this.autoSaveTimeout);
        }
        
        this.lastSaved.textContent = 'Saving...';
        
        this.autoSaveTimeout = setTimeout(() => {
            this.saveCurrentNote();
        }, 1000);
    }

    saveCurrentNote() {
        if (!this.currentNoteId) return;

        const note = this.notes.find(n => n.id === this.currentNoteId);
        if (!note) return;

        note.title = this.noteTitle.value || 'Untitled Note';
        note.content = this.noteContent.value;

        this.saveNotes();
        this.renderNotesList();
    }

    deleteCurrentNote() {
        if (!this.currentNoteId) return;

        if (!confirm('Delete note?')) {
            return;
        }

        this.notes = this.notes.filter(n => n.id !== this.currentNoteId);
        this.saveNotes();
        this.renderNotesList();

        if (this.notes.length > 0) {
            this.selectNote(this.notes[0].id);
        } else {
            this.currentNoteId = null;
            this.noteTitle.value = '';
            this.noteContent.value = '';
        }
    }

    async exportCurrentNote() {
        if (!this.currentNoteId) return;

        const note = this.notes.find(n => n.id === this.currentNoteId);
        if (!note) return;

        if (electronAPILocal) {
            const result = await electronAPILocal.exportNote(note);
            if (result && result.success && !result.canceled) {
                alert(`Note exported to: ${result.filePath}`);
            }
        }
    }

    sanitizeFilename(filename) {
        return filename.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    }

    searchNotes(query) {
        this.renderNotesList(query.toLowerCase());
    }

    renderNotesList(searchQuery = '') {
        const filteredNotes = searchQuery 
            ? this.notes.filter(note => 
                note.title.toLowerCase().includes(searchQuery) || 
                note.content.toLowerCase().includes(searchQuery)
              )
            : this.notes;

        if (filteredNotes.length === 0) {
            this.notesList.innerHTML = '<div style="padding: 20px; text-align: center; color: white;">No notes found</div>';
            return;
        }

        this.notesList.innerHTML = filteredNotes.map(note => {
            const preview = note.content.substring(0, 50).replace(/\n/g, ' ');
            const isActive = note.id === this.currentNoteId;
            
            return `
                <div class="note-item ${isActive ? 'active' : ''}" data-note-id="${note.id}">
                    <div class="note-item-title">${this.escapeHtml(note.title)}</div>
                    <div class="note-item-preview">${this.escapeHtml(preview)}${note.content.length > 50 ? '...' : ''}</div>
                </div>
            `;
        }).join('');

        // attach click handlers
        this.notesList.querySelectorAll('.note-item').forEach(item => {
            item.addEventListener('click', () => {
                this.selectNote(item.dataset.noteId);
            });
        });
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    previewNote() {
        if (!this.currentNoteId) return;

        const note = this.notes.find(n => n.id === this.currentNoteId);
        if (!note) return;

        // Update note content first
        note.content = this.noteContent.value;

        // Render and show preview
        const previewContent = document.getElementById('previewContent');
        const previewModal = document.getElementById('previewModal');

        if (previewContent && previewModal) {
            previewContent.innerHTML = this.renderNoteContent(note);
            previewModal.style.display = 'block';
        }
    }

    renderNoteContent(note) {
        let content = note.content;

        // parse mardown images
        content = content.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" style="max-width: 100%; border-radius: 4px;">');

        // Simple markdown formatting
        content = content.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        content = content.replace(/\*([^*]+)\*/g, '<em>$1</em>');
        content = content.replace(/^# (.+)$/gm, '<h1>$1</h1>');
        content = content.replace(/^## (.+)$/gm, '<h2>$1</h2>');
        // content = content.replace(/\n/g, '<br>');

        return content;
    }
}

// Import button — guard against missing bridge and operate on the app instance.
document.getElementById('importBtn').addEventListener('click', async () => {
    const api = (typeof electronAPILocal !== 'undefined') ? electronAPILocal : (window.electronAPI || null);
    if (!api || typeof api.importNotesFile !== 'function') {
        console.warn('Import not available: electronAPI.importNotesFile missing');
        alert('Import is not available in this environment.');
        return;
    }

    try {
        const importedNotes = await api.importNotesFile();
        if (importedNotes && Array.isArray(importedNotes)) {
            // operate on the application instance saved on window
            if (window.app && typeof window.app === 'object') {
                window.app.notes = importedNotes;
                await window.app.saveNotes();
                window.app.renderNotesList();
                if (window.app.notes.length > 0) {
                    window.app.selectNote(window.app.notes[0].id);
                }
            } else {
                console.warn('App instance not found on window; cannot import into app state');
                alert('Imported notes received but app instance not available.');
            }
        }
    } catch (err) {
        console.error('Error importing notes:', err);
        alert('Failed to import notes. See console for details.');
    }
});

// initialize the app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    // Save the instance to window so external handlers (imports, demos) can
    // reference and update the app state reliably.
    window.app = new NotesApp();
});